// Profile page interactivity for ShopHub

// Profile picture upload
const profilePicInput = document.getElementById('profilePicInput');
const profilePicImg = document.getElementById('profilePicImg');
if (profilePicInput && profilePicImg) {
  profilePicInput.addEventListener('change', function(e) {
    const file = e.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = function(evt) {
        profilePicImg.src = evt.target.result;
      };
      reader.readAsDataURL(file);
    }
  });
}

// Tab switching
const tabBtns = document.querySelectorAll('.profile-tab-btn');
const tabPanels = document.querySelectorAll('.profile-tab-panel');
tabBtns.forEach((btn, idx) => {
  btn.addEventListener('click', () => {
    tabBtns.forEach(b => b.classList.remove('active'));
    tabPanels.forEach(p => p.classList.remove('active'));
    btn.classList.add('active');
    tabPanels[idx].classList.add('active');
  });
});

// Dark/Light mode toggle
const modeToggle = document.getElementById('modeToggle');
if (modeToggle) {
  modeToggle.addEventListener('click', () => {
    document.body.classList.toggle('light-mode');
    modeToggle.textContent = document.body.classList.contains('light-mode') ? '🌙 Dark Mode' : '☀️ Light Mode';
  });
}

// Dummy save for address/password
function saveAddress() {
  alert('Address saved!');
}
function savePassword() {
  alert('Password changed!');
}
window.saveAddress = saveAddress;
window.savePassword = savePassword;

// Social links (dummy)
function connectSocial(platform) {
  alert('Connecting to ' + platform + '...');
}
window.connectSocial = connectSocial;
