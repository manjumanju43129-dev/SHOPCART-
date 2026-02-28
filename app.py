from flask import Flask, request, jsonify, send_from_directory, session, g  # type: ignore[import]
import os
import smtplib
import ssl
from email.message import EmailMessage
import uuid
import json
from typing import Any, Dict
from datetime import datetime, timedelta
from functools import wraps
import requests  # type: ignore[import]
import jwt  # type: ignore[import]
from werkzeug.security import generate_password_hash, check_password_hash  # type: ignore[import]

app = Flask(__name__, static_folder='.')
app.secret_key = os.environ.get('SECRET_KEY', 'shophub-dev-secret-key-change-in-prod')

# Database configuration (SQLite)
app.config['SQLALCHEMY_DATABASE_URI'] = 'sqlite:///shop_app.db'
app.config['SQLALCHEMY_TRACK_MODIFICATIONS'] = False

from models import db, User  # type: ignore[import]
db.init_app(app)

# Create tables on first run
with app.app_context():
    db.create_all()

# Simple CORS handling for development
from flask_cors import CORS  # type: ignore[import]
CORS(app)

# Google OAuth config
GOOGLE_CLIENT_ID = os.environ.get('GOOGLE_CLIENT_ID', '590513627756-s8k52kdq5vqqqthbt4grb8v07cpv1i0b.apps.googleusercontent.com')

# JWT config
JWT_SECRET = os.environ.get('JWT_SECRET', app.secret_key)
JWT_EXPIRY_HOURS = int(os.environ.get('JWT_EXPIRY_HOURS', '24'))


# ── JWT Helpers ───────────────────────────────────────────────────────

def create_jwt(user: Any) -> str:
    """Create a JWT token for the given user."""
    payload = {
        'user_id': user.id,
        'email': user.email or '',
        'username': user.username or '',
        'role': user.role or 'customer',
        'iat': datetime.utcnow(),
        'exp': datetime.utcnow() + timedelta(hours=JWT_EXPIRY_HOURS)
    }
    return jwt.encode(payload, JWT_SECRET, algorithm='HS256')


def decode_jwt_token(token: str) -> Dict[str, Any] | None:
    """Decode and verify a JWT token. Returns payload or None."""
    try:
        return jwt.decode(token, JWT_SECRET, algorithms=['HS256'])  # type: ignore[return-value]
    except jwt.ExpiredSignatureError:
        return None
    except jwt.InvalidTokenError:
        return None


def require_auth(f):  # type: ignore[return]
    """Decorator: require valid JWT in Authorization header."""
    @wraps(f)
    def decorated(*args, **kwargs):  # type: ignore[return]
        auth_header = request.headers.get('Authorization', '')
        if not auth_header.startswith('Bearer '):
            return jsonify({'success': False, 'error': 'Missing or invalid Authorization header'}), 401

        token = auth_header[7:]  # Strip 'Bearer '
        payload = decode_jwt_token(token)
        if not payload:
            return jsonify({'success': False, 'error': 'Invalid or expired token'}), 401

        user = User.query.get(payload.get('user_id'))
        if not user:
            return jsonify({'success': False, 'error': 'User not found'}), 401

        g.current_user = user
        g.jwt_payload = payload
        return f(*args, **kwargs)
    return decorated


def require_role(*roles):  # type: ignore[return]
    """Decorator: require current user to have one of the specified roles."""
    def decorator(f):  # type: ignore[return]
        @wraps(f)
        @require_auth
        def decorated(*args, **kwargs):  # type: ignore[return]
            if g.current_user.role not in roles:
                return jsonify({'success': False, 'error': f'Requires role: {", ".join(roles)}'}), 403
            return f(*args, **kwargs)
        return decorated
    return decorator

SMTP_HOST = os.environ.get('SMTP_HOST', 'smtp.gmail.com')
SMTP_PORT = int(os.environ.get('SMTP_PORT', 587))
SMTP_USER = os.environ.get('SMTP_USER')
SMTP_PASS = os.environ.get('SMTP_PASS')
FROM_EMAIL = os.environ.get('FROM_EMAIL', SMTP_USER)

# Twilio config (optional)
TWILIO_SID = os.environ.get('TWILIO_SID')
TWILIO_TOKEN = os.environ.get('TWILIO_TOKEN')
TWILIO_FROM = os.environ.get('TWILIO_FROM')

# Dev mode: when set to '1' the server will return the generated code in responses for testing
DEV_MODE = os.environ.get('DEV_MODE') == '1'

# Files to persist verification data
VERIFIED_FILE = 'verified_emails.json'
PENDING_TOKENS_FILE = 'pending_tokens.json'
MENU_FILE = 'menu.json'
PAYMENTS_FILE = 'payment_history.json'
ORDERS_FILE = 'order_history.json'
UPLOAD_DIR = 'uploads'

def read_json(path: str) -> Dict[str, Any]:
    if not os.path.exists(path):
        return {}
    try:
        with open(path, 'r', encoding='utf-8') as f:
            data = json.load(f)
            return data if isinstance(data, dict) else {}
    except Exception:
        return {}

def write_json(path, data):
    with open(path, 'w', encoding='utf-8') as f:
        json.dump(data, f, indent=2)


def ensure_upload_dir():
    if not os.path.exists(UPLOAD_DIR):
        os.makedirs(UPLOAD_DIR, exist_ok=True)

def add_verified_email(email: str) -> None:
    data: Dict[str, Any] = read_json(VERIFIED_FILE)
    verified = data.setdefault('verified', [])
    if email.lower() not in verified:
        verified.append(email.lower())
        write_json(VERIFIED_FILE, data)

def is_email_verified(email: str) -> bool:
    data = read_json(VERIFIED_FILE)
    verified = data.get('verified', [])
    return email.lower() in verified


def add_verified_phone(phone: str) -> None:
    data: Dict[str, Any] = read_json(VERIFIED_FILE)
    verified = data.setdefault('verified', [])
    if phone not in verified:
        verified.append(phone)
        write_json(VERIFIED_FILE, data)



def is_phone_verified(phone: str) -> bool:
    data = read_json(VERIFIED_FILE)
    verified = data.get('verified', [])
    return phone in verified


def send_sms_via_twilio(to_number, body):
    if not (TWILIO_SID and TWILIO_TOKEN and TWILIO_FROM):
        raise RuntimeError('Twilio credentials not configured')
    url = f'https://api.twilio.com/2010-04-01/Accounts/{TWILIO_SID}/Messages.json'
    data = {
        'From': TWILIO_FROM,
        'To': to_number,
        'Body': body
    }
    resp = requests.post(url, data=data, auth=(TWILIO_SID, TWILIO_TOKEN), timeout=10)
    resp.raise_for_status()
    return resp.json()


def _ensure_whatsapp_prefix(number_or_value):
    if not number_or_value:
        return number_or_value
    return number_or_value if str(number_or_value).startswith('whatsapp:') else f'whatsapp:{number_or_value}'


def send_whatsapp_via_twilio(to_number, body):
    if not (TWILIO_SID and TWILIO_TOKEN and TWILIO_FROM):
        raise RuntimeError('Twilio credentials not configured')
    url = f'https://api.twilio.com/2010-04-01/Accounts/{TWILIO_SID}/Messages.json'
    data = {
        'From': _ensure_whatsapp_prefix(TWILIO_FROM),
        'To': _ensure_whatsapp_prefix(to_number),
        'Body': body
    }
    resp = requests.post(url, data=data, auth=(TWILIO_SID, TWILIO_TOKEN), timeout=10)
    resp.raise_for_status()
    return resp.json()



@app.route('/')
def index():
    return send_from_directory('.', 'login.html')


@app.route('/<path:path>')
def static_proxy(path):
    # serve static files (css, js, images, etc.)
    return send_from_directory('.', path)


# Admin API: read/write menu (categories/products)
@app.route('/admin/menu', methods=['GET', 'POST'])
def admin_menu():
    if request.method == 'GET':
        return send_from_directory('.', MENU_FILE)
    try:
        data = request.get_json()
        if data is None:
            return jsonify({'success': False, 'error': 'No JSON body'}), 400
        write_json(MENU_FILE, data)
        return jsonify({'success': True})
    except Exception as e:
        app.logger.exception('Failed to save menu')
        return jsonify({'success': False, 'error': str(e)}), 500


# Admin API: payments
@app.route('/admin/payments', methods=['GET', 'POST'])
def admin_payments():
    if request.method == 'GET':
        return send_from_directory('.', PAYMENTS_FILE)
    try:
        data = request.get_json()
        write_json(PAYMENTS_FILE, data or [])
        return jsonify({'success': True})
    except Exception as e:
        app.logger.exception('Failed to save payments')
        return jsonify({'success': False, 'error': str(e)}), 500


# Admin API: orders
@app.route('/admin/orders', methods=['GET', 'POST'])
def admin_orders():
    if request.method == 'GET':
        return send_from_directory('.', ORDERS_FILE)
    try:
        data = request.get_json()
        write_json(ORDERS_FILE, data or [])
        return jsonify({'success': True})
    except Exception as e:
        app.logger.exception('Failed to save orders')
        return jsonify({'success': False, 'error': str(e)}), 500


# Upload images for categories/products
@app.route('/admin/upload_image', methods=['POST'])
def upload_image():
    ensure_upload_dir()
    if 'file' not in request.files:
        return jsonify({'success': False, 'error': 'No file uploaded'}), 400
    f = request.files['file']
    filename = f.filename
    # Basic sanitization
    filename = filename.replace('..', '')
    target = os.path.join(UPLOAD_DIR, filename)
    try:
        f.save(target)
        return jsonify({'success': True, 'path': f'/{UPLOAD_DIR}/{filename}'})
    except Exception as e:
        app.logger.exception('Failed to save upload')
        return jsonify({'success': False, 'error': str(e)}), 500


@app.route('/send_otp', methods=['POST'])
def send_otp():
    data = request.get_json() or {}
    to_email = data.get('email')
    otp = data.get('otp')

    if not to_email or not otp:
        return jsonify({'success': False, 'error': 'Missing email or otp'}), 400

    if not SMTP_USER or not SMTP_PASS:
        return jsonify({'success': False, 'error': 'SMTP credentials not configured on server'}), 500

    try:
        msg = EmailMessage()
        msg['Subject'] = f'ShopHub — Your verification code'
        msg['From'] = FROM_EMAIL
        msg['To'] = to_email
        msg.set_content(f'Your ShopHub verification code is: {otp}\nIt will expire in 10 minutes.')

        context = ssl.create_default_context()
        with smtplib.SMTP(SMTP_HOST, SMTP_PORT) as server:
            server.starttls(context=context)
            server.login(str(SMTP_USER), str(SMTP_PASS))
            server.send_message(msg)

        return jsonify({'success': True})
    except Exception as e:
        app.logger.exception('Failed to send email')
        return jsonify({'success': False, 'error': str(e)}), 500


@app.route('/request_sms', methods=['POST'])
def request_sms():
    data = request.get_json() or {}
    phone = data.get('phone')
    if not phone:
        return jsonify({'success': False, 'error': 'Missing phone'}), 400

    # Normalize phone (basic) — in production use proper validation
    phone = phone.strip()

    # Generate 6-digit code
    code = str(100000 + (uuid.uuid4().int % 900000))
    expiry = (datetime.utcnow() + timedelta(minutes=10)).isoformat()

    pending = read_json(PENDING_TOKENS_FILE) or {}
    pending_key = f'sms:{phone}'
    pending[pending_key] = {'phone': phone, 'code': code, 'expiry': expiry}
    write_json(PENDING_TOKENS_FILE, pending)

    body = f'Your ShopHub verification code is: {code}. It expires in 10 minutes.'

    # Try Twilio first
    last_exc = None
    try:
        via = data.get('via', 'sms') if isinstance(data, dict) else 'sms'
        if TWILIO_SID and TWILIO_TOKEN and TWILIO_FROM:
            if via == 'whatsapp':
                send_whatsapp_via_twilio(phone, body)
            else:
                send_sms_via_twilio(phone, body)
            return jsonify({'success': True})
    except Exception as e:
        last_exc = str(e)
        app.logger.exception('Twilio send failed')

    # If Twilio not configured, but in DEV_MODE, return code in response for testing
    if DEV_MODE:
        return jsonify({'success': True, 'dev_code': code})

    # Return useful error for debugging
    return jsonify({'success': False, 'error': 'SMS/WhatsApp provider error', 'details': last_exc}), 500


@app.route('/verify_sms', methods=['POST'])
def verify_sms():
    data = request.get_json() or {}
    phone = data.get('phone')
    code = data.get('code')
    if not phone or not code:
        return jsonify({'success': False, 'error': 'Missing phone or code'}), 400

    pending = read_json(PENDING_TOKENS_FILE) or {}
    pending_key = f'sms:{phone}'
    info = pending.get(pending_key)
    if not info or not isinstance(info, dict):
        return jsonify({'success': False, 'error': 'No pending code for this phone'}), 400

    try:
        expiry = datetime.fromisoformat(info.get('expiry', ''))
    except Exception:
        expiry = datetime.utcnow() - timedelta(seconds=1)

    if datetime.utcnow() > expiry:
        pending.pop(pending_key, None)
        write_json(PENDING_TOKENS_FILE, pending)
        return jsonify({'success': False, 'error': 'Code expired'}), 400

    if str(info.get('code')) != str(code):
        return jsonify({'success': False, 'error': 'Invalid code'}), 400

    # Verified
    add_verified_phone(str(phone))
    pending.pop(pending_key, None)
    write_json(PENDING_TOKENS_FILE, pending)
    return jsonify({'success': True})


@app.route('/request_verify', methods=['POST'])
def request_verify():
    # Create a verification token and send a verification link to the email
    data = request.get_json() or {}
    to_email = data.get('email')
    if not to_email:
        return jsonify({'success': False, 'error': 'Missing email'}), 400

    if not SMTP_USER or not SMTP_PASS:
        return jsonify({'success': False, 'error': 'SMTP credentials not configured on server'}), 500

    token = str(uuid.uuid4())
    expiry = (datetime.utcnow() + timedelta(hours=24)).isoformat()

    pending = read_json(PENDING_TOKENS_FILE) or {}
    pending[token] = {'email': to_email.lower(), 'expiry': expiry}
    write_json(PENDING_TOKENS_FILE, pending)

    # Build verification link
    host = request.host_url.rstrip('/')
    verify_link = f"{host}/verify?token={token}"

    # Send verification email
    try:
        msg = EmailMessage()
        msg['Subject'] = 'ShopHub — Verify your email'
        msg['From'] = FROM_EMAIL
        msg['To'] = to_email
        msg.set_content(f"Click the link to verify your email for ShopHub:\n\n{verify_link}\n\nThis link expires in 24 hours.")

        if SMTP_USER and SMTP_PASS:
            context = ssl.create_default_context()
            with smtplib.SMTP(SMTP_HOST, SMTP_PORT) as server:
                server.starttls(context=context)
                server.login(SMTP_USER, SMTP_PASS)
                server.send_message(msg)
            return jsonify({'success': True})

        # If SMTP not configured but in DEV_MODE, return the link in response for testing
        if DEV_MODE:
            return jsonify({'success': True, 'dev_link': verify_link, 'token': token})

        return jsonify({'success': False, 'error': 'SMTP not configured on server'}), 500
    except Exception as e:
        app.logger.exception('Failed to send verification email')
        return jsonify({'success': False, 'error': str(e)}), 500


@app.route('/test_whatsapp', methods=['POST'])
def test_whatsapp():
    # Debug helper to attempt a WhatsApp send and return Twilio response or error
    data = request.get_json() or {}
    phone = data.get('phone')
    body = data.get('body', 'ShopHub test WhatsApp message')
    if not phone:
        return jsonify({'success': False, 'error': 'Missing phone'}), 400
    if not (TWILIO_SID and TWILIO_TOKEN and TWILIO_FROM):
        return jsonify({'success': False, 'error': 'Twilio credentials not configured on server'}), 500
    try:
        resp = send_whatsapp_via_twilio(phone, body)
        return jsonify({'success': True, 'twilio': resp})
    except Exception as e:
        app.logger.exception('Test WhatsApp send failed')
        return jsonify({'success': False, 'error': str(e)}), 500


@app.route('/verify')
def verify():
    token = request.args.get('token')
    if not token:
        return 'Invalid verification link', 400

    pending = read_json(PENDING_TOKENS_FILE) or {}
    info = pending.get(token)
    if not info or not isinstance(info, dict):
        return '<h3>Invalid or expired verification link.</h3>', 400

    # Check expiry
    try:
        expiry = datetime.fromisoformat(info.get('expiry', ''))
    except Exception:
        expiry = datetime.utcnow() - timedelta(seconds=1)

    if datetime.utcnow() > expiry:
        # remove token
        pending.pop(token, None)
        write_json(PENDING_TOKENS_FILE, pending)
        return '<h3>Verification link expired.</h3>', 400

    email = info.get('email', '')
    add_verified_email(str(email))
    # remove token
    pending.pop(token, None)
    write_json(PENDING_TOKENS_FILE, pending)

    return f"<h3>Email {email} verified successfully.</h3><p><a href=\"/login.html\">Return to login</a></p>"


@app.route('/is_verified')
def is_verified():
    # Support both email and phone queries
    email = request.args.get('email')
    phone = request.args.get('phone')
    if phone:
        return jsonify({'verified': is_phone_verified(phone)})
    if email:
        return jsonify({'verified': is_email_verified(email)})
    return jsonify({'verified': False})


# ── Auth API ───────────────────────────────────────────────────────────

@app.route('/api/send-registration-otp', methods=['POST'])
def api_send_registration_otp():
    """Generate OTP and send to email for registration verification."""
    data = request.get_json() or {}
    email = (data.get('email') or '').strip().lower()

    if not email or '@' not in email:
        return jsonify({'success': False, 'error': 'Please enter a valid email'}), 400

    # Check if email already registered
    if User.query.filter_by(email=email).first():
        return jsonify({'success': False, 'error': 'An account with this email already exists. Try signing in.'}), 409

    # Generate 6-digit OTP
    import random
    otp = str(random.randint(100000, 999999))
    expiry = (datetime.utcnow() + timedelta(minutes=10)).isoformat()

    # Store OTP
    pending: Dict[str, Any] = read_json(PENDING_TOKENS_FILE)
    if not isinstance(pending, dict):
        pending = {}
    pending_key = f'reg:{email}'
    pending[pending_key] = {'email': email, 'otp': otp, 'expiry': expiry}
    write_json(PENDING_TOKENS_FILE, pending)

    # Send email (or return in dev mode)
    if SMTP_USER and SMTP_PASS:
        try:
            msg = EmailMessage()
            msg['Subject'] = 'ShopHub — Your verification code'
            msg['From'] = FROM_EMAIL
            msg['To'] = email
            msg.set_content(f'Your ShopHub verification code is: {otp}\nIt will expire in 10 minutes.')

            context = ssl.create_default_context()
            with smtplib.SMTP(SMTP_HOST, SMTP_PORT) as server:
                server.starttls(context=context)
                server.login(str(SMTP_USER), str(SMTP_PASS))
                server.send_message(msg)

            result: Dict[str, Any] = {'success': True, 'message': f'Verification code sent to {email}'}
            if DEV_MODE:
                result['dev_otp'] = otp
            return jsonify(result)
        except Exception as e:
            app.logger.exception('Failed to send registration OTP')
            # Fall through to dev mode response
            return jsonify({'success': True, 'message': f'Code sent to {email}', 'dev_otp': otp,
                            'dev_note': f'SMTP failed ({str(e)}), showing OTP for testing'}), 200
    else:
        # No SMTP configured — always return OTP for dev/testing
        return jsonify({
            'success': True,
            'message': f'Verification code sent to {email}',
            'dev_otp': otp,
            'dev_note': 'SMTP not configured, showing OTP for testing'
        })


@app.route('/api/verify-registration-otp', methods=['POST'])
def api_verify_registration_otp():
    """Verify the OTP sent to email during registration."""
    data = request.get_json() or {}
    email = (data.get('email') or '').strip().lower()
    otp = (data.get('otp') or '').strip()

    if not email or not otp:
        return jsonify({'success': False, 'error': 'Email and verification code are required'}), 400

    pending: Dict[str, Any] = read_json(PENDING_TOKENS_FILE)
    if not isinstance(pending, dict):
        pending = {}
    pending_key = f'reg:{email}'
    info = pending.get(pending_key)

    if not info:
        return jsonify({'success': False, 'error': 'No verification code found. Please request a new one.'}), 400

    # Check expiry
    try:
        expiry = datetime.fromisoformat(info.get('expiry', ''))
    except Exception:
        expiry = datetime.utcnow() - timedelta(seconds=1)

    if datetime.utcnow() > expiry:
        del pending[pending_key]
        write_json(PENDING_TOKENS_FILE, pending)
        return jsonify({'success': False, 'error': 'Code expired. Please request a new one.'}), 400

    if info.get('otp') != otp:
        return jsonify({'success': False, 'error': 'Incorrect code. Please try again.'}), 400

    # Mark as verified (keep in pending for the registration step to check)
    info['verified'] = True
    pending[pending_key] = info
    write_json(PENDING_TOKENS_FILE, pending)

    return jsonify({'success': True, 'message': 'Email verified!'})


@app.route('/api/register', methods=['POST'])
def api_register():
    """Register a new user with email + password."""
    data = request.get_json() or {}
    email = (data.get('email') or '').strip().lower()
    password = data.get('password', '')
    username = (data.get('username') or '').strip() or None
    phone = (data.get('phone') or '').strip() or None

    if not email:
        return jsonify({'success': False, 'error': 'Email is required'}), 400
    if not password or len(password) < 6:
        return jsonify({'success': False, 'error': 'Password must be at least 6 characters'}), 400

    # Check for duplicate email
    if User.query.filter_by(email=email).first():
        return jsonify({'success': False, 'error': 'An account with this email already exists'}), 409

    # Check for duplicate username if provided
    if username and User.query.filter_by(username=username).first():
        return jsonify({'success': False, 'error': 'This username is already taken'}), 409

    # Check for duplicate phone if provided
    if phone and User.query.filter_by(phone=phone).first():
        return jsonify({'success': False, 'error': 'This phone number is already registered'}), 409

    user = User(
        email=email,
        username=username,
        phone=phone,
        password_hash=generate_password_hash(password),
        role='customer'
    )
    db.session.add(user)
    db.session.commit()

    token = create_jwt(user)
    return jsonify({'success': True, 'user': user.to_dict(), 'token': token}), 201


@app.route('/api/login', methods=['POST'])
def api_login():
    """Login with phone+username (login.html) or username+password (signin.html)."""
    data = request.get_json() or {}
    phone = (data.get('phone') or '').strip()
    username = (data.get('username') or '').strip()
    password = data.get('password', '')

    # ── Path A: username/email + password login ──
    if username and password:
        # Try username first, then email
        user = User.query.filter_by(username=username).first()
        if not user:
            user = User.query.filter_by(email=username.lower()).first()
        if not user or not user.password_hash:
            return jsonify({'success': False, 'error': 'Invalid email/username or password'}), 401
        if not check_password_hash(user.password_hash, password):
            return jsonify({'success': False, 'error': 'Invalid email/username or password'}), 401

        token = create_jwt(user)
        return jsonify({'success': True, 'user': user.to_dict(), 'token': token})

    # ── Path B: phone-based login ──
    if phone:
        user = User.query.filter_by(phone=phone).first()
        if not user:
            user = User(
                phone=phone,
                username=username or None,
                role='customer'
            )
            db.session.add(user)
            db.session.commit()
        elif username and not user.username:
            user.username = username
            db.session.commit()

        token = create_jwt(user)
        return jsonify({'success': True, 'user': user.to_dict(), 'token': token})

    return jsonify({'success': False, 'error': 'Please provide phone or username + password'}), 400


@app.route('/api/me', methods=['GET'])
@require_auth
def api_me():
    """Return current logged-in user info (JWT protected)."""
    return jsonify({'success': True, 'user': g.current_user.to_dict()})


@app.route('/api/logout', methods=['POST'])
def api_logout():
    """Client-side logout — JWT is stateless, just clear on client."""
    session.pop('user_id', None)
    return jsonify({'success': True})


@app.route('/api/admin/set-role', methods=['POST'])
@require_role('admin')
def api_set_role():
    """Admin-only: change a user's role."""
    data = request.get_json() or {}
    target_user_id = data.get('user_id')
    new_role = (data.get('role') or '').strip().lower()

    if not target_user_id or not new_role:
        return jsonify({'success': False, 'error': 'user_id and role are required'}), 400

    valid_roles = ['customer', 'seller', 'admin']
    if new_role not in valid_roles:
        return jsonify({'success': False, 'error': f'Invalid role. Must be one of: {", ".join(valid_roles)}'}), 400

    target_user = User.query.get(target_user_id)
    if not target_user:
        return jsonify({'success': False, 'error': 'User not found'}), 404

    target_user.role = new_role
    db.session.commit()
    return jsonify({'success': True, 'user': target_user.to_dict(), 'message': f'Role updated to {new_role}'})


@app.route('/api/google-login', methods=['POST'])
def api_google_login():
    """Handle Google Sign-In: decode JWT credential, find/create user."""
    data = request.get_json() or {}
    credential = data.get('credential', '')

    if not credential:
        return jsonify({'success': False, 'error': 'Missing Google credential'}), 400

    # Decode the Google JWT token (without full verification for dev)
    # In production, use google-auth library to verify the token properly
    try:
        import base64
        # JWT = header.payload.signature — we need the payload
        parts = credential.split('.')
        if len(parts) != 3:
            return jsonify({'success': False, 'error': 'Invalid credential format'}), 400

        # Decode payload (add padding if needed)
        payload_b64 = parts[1]
        padding = 4 - len(payload_b64) % 4
        if padding != 4:
            payload_b64 += '=' * padding
        payload = json.loads(base64.urlsafe_b64decode(payload_b64))

        google_email = payload.get('email', '').lower()
        google_name = payload.get('name', '')
        google_picture = payload.get('picture', '')
        google_sub = payload.get('sub', '')  # Google user ID

        if not google_email:
            return jsonify({'success': False, 'error': 'Could not read email from Google account'}), 400

        # Find or create user by email
        user = User.query.filter_by(email=google_email).first()
        if not user:
            # Auto-create account for Google users
            user = User(
                email=google_email,
                username=google_name or google_email.split('@')[0],
                role='customer'
            )
            db.session.add(user)
            db.session.commit()

        token = create_jwt(user)
        return jsonify({
            'success': True,
            'user': user.to_dict(),
            'token': token,
            'google_profile': {
                'name': google_name,
                'email': google_email,
                'picture': google_picture,
                'sub': google_sub
            }
        })

    except Exception as e:
        app.logger.exception('Google login failed')
        return jsonify({'success': False, 'error': f'Google login error: {str(e)}'}), 500


if __name__ == '__main__':
    port = int(os.environ.get('PORT', 5000))
    app.run(host='0.0.0.0', port=port, debug=True)
