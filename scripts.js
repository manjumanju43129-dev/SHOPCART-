// Global category filter for category pages.
// Read initial value from window (category pages set `window.categoryPageFilter` before this script loads).
let categoryPageFilter = (typeof window !== 'undefined' && window.categoryPageFilter) ? window.categoryPageFilter : null;

// Login/Logout Functionality
function checkLoginStatus() {
	const loggedInUser = localStorage.getItem('shopHubLoggedIn');
	const accountText = document.getElementById('accountText');
	const accountLink = document.getElementById('accountLink');

	if (loggedInUser && accountText) {
		try {
			const user = JSON.parse(loggedInUser) || {};
			const name = user.username || user.name || (user.email ? (user.email.split('@')[0]) : null) || user.phone || 'Account';
			accountText.textContent = `${name} (Logout)`;
			if (accountLink) accountLink.style.cursor = 'pointer';
		} catch (e) {
			console.warn('Invalid shopHubLoggedIn data', e);
		}
	} else if (accountText) {
		accountText.textContent = 'Login';
	}
}

function handleAccountClick() {
	const loggedInUser = localStorage.getItem('shopHubLoggedIn');

	if (loggedInUser) {
		// User is logged in, offer logout
		if (confirm('Click OK to logout from ShopHub')) {
			localStorage.removeItem('shopHubLoggedIn');
			window.location.href = 'login.html';
		}
	} else {
		// User is not logged in, redirect to login
		window.location.href = 'login.html';
	}
}

// Check login status when page loads
window.addEventListener('load', checkLoginStatus);

// Admin Mode: Press 'ssd' to open admin panel
let adminKeyBuffer = '';
document.addEventListener('keypress', function (e) {
	adminKeyBuffer += e.key.toLowerCase();
	if (adminKeyBuffer.length > 10) adminKeyBuffer = adminKeyBuffer.slice(-10);
	if (adminKeyBuffer.endsWith('ssd')) {
		adminKeyBuffer = '';
		openAdminMode();
	}
});

function openAdminMode() {
	sessionStorage.setItem('adminMode', 'true');
	window.location.href = 'admin.html';
}

document.addEventListener('DOMContentLoaded', () => {
	const TAX_RATE = 0.05;
	const cart = { items: [] };
	let allProducts = [];
	let filteredProducts = [];
	let currentProduct = null;

	// Embedded menu data - Premium Men's Collection (with images for offline/file:// access)
	const menuData = {
		"stores": [
			{
				"id": "store_1", "name": "Suits & Blazers", "category": "suits-blazers",
				"items": [
					{ "id": "p1", "name": "Premium Black Blazer", "price": 245, "image": "uploads/black_blazer.png", "description": "Tailored slim-fit blazer in midnight black wool blend", "rating": 4.9, "reviews": 342 },
					{ "id": "p2", "name": "Navy Blue Suit Set", "price": 385, "image": "uploads/navy_blue_suit.png", "description": "Two-piece suit with peak lapel, Italian fabric", "rating": 4.8, "reviews": 276 },
					{ "id": "p3", "name": "Charcoal Wool Blazer", "price": 275, "image": "uploads/charcoal_wool_blazer.png", "description": "Single-breasted wool blazer, modern cut", "rating": 4.7, "reviews": 198 },
					{ "id": "p4", "name": "Double-Breasted Suit", "price": 420, "image": "uploads/double_breasted_suit.png", "description": "Classic double-breasted design with gold buttons", "rating": 4.9, "reviews": 164 },
					{ "id": "p5", "name": "Velvet Dinner Jacket", "price": 350, "image": "uploads/velvet_dinner_jacket.png", "description": "Luxury velvet tuxedo jacket for black-tie events", "rating": 4.8, "reviews": 223 },
					{ "id": "p6", "name": "Linen Summer Blazer", "price": 195, "image": "uploads/linen_summer_blazer.png", "description": "Breathable linen blazer for warm-weather elegance", "rating": 4.6, "reviews": 145 }
				]
			},
			{
				"id": "store_2", "name": "Dress Shirts", "category": "dress-shirts",
				"items": [
					{ "id": "p7", "name": "Silk Dress Shirt White", "price": 95, "image": "uploads/white_silk_shirt.png", "description": "Pure silk French-cuff dress shirt, crisp white", "rating": 4.7, "reviews": 198 },
					{ "id": "p8", "name": "Egyptian Cotton Oxford", "price": 85, "image": "uploads/cotton_oxford_shirt.png", "description": "Premium Egyptian cotton button-down oxford", "rating": 4.8, "reviews": 312 },
					{ "id": "p9", "name": "Slim Fit Black Shirt", "price": 78, "image": "uploads/black_dress_shirt.png", "description": "Stretch cotton slim-fit shirt in jet black", "rating": 4.6, "reviews": 256 },
					{ "id": "p10", "name": "French Blue Chambray", "price": 92, "image": "uploads/blue_chambray_shirt.png", "description": "Soft chambray weave shirt in French blue", "rating": 4.7, "reviews": 189 },
					{ "id": "p11", "name": "Pinstripe Dress Shirt", "price": 88, "image": "uploads/pinstripe_shirt.png", "description": "Fine pinstripe pattern on premium cotton", "rating": 4.5, "reviews": 167 },
					{ "id": "p12", "name": "Spread Collar Lilac", "price": 82, "image": "uploads/lilac_spread_shirt.png", "description": "Italian-collar shirt in subtle lilac shade", "rating": 4.6, "reviews": 143 }
				]
			},
			{
				"id": "store_3", "name": "Denim & Trousers", "category": "denim-trousers",
				"items": [
					{ "id": "p13", "name": "Designer Denim Jeans", "price": 165, "image": "uploads/designer_denim_jeans.png", "description": "Japanese selvedge denim, slim tapered fit", "rating": 4.8, "reviews": 287 },
					{ "id": "p14", "name": "Tailored Wool Trousers", "price": 145, "image": "uploads/wool_trousers.png", "description": "Flat-front wool trousers with crease detail", "rating": 4.7, "reviews": 234 },
					{ "id": "p15", "name": "Stretch Chinos Khaki", "price": 89, "image": "uploads/khaki_chinos.png", "description": "Comfortable stretch chinos in classic khaki", "rating": 4.6, "reviews": 321 },
					{ "id": "p16", "name": "Black Slim Trousers", "price": 125, "image": "uploads/black_slim_trousers.png", "description": "Modern slim-cut trousers, wrinkle-resistant", "rating": 4.8, "reviews": 198 },
					{ "id": "p17", "name": "Raw Indigo Denim", "price": 195, "image": "uploads/raw_indigo_denim.png", "description": "Premium raw indigo Japanese denim, straight leg", "rating": 4.9, "reviews": 156 },
					{ "id": "p18", "name": "Pleated Dress Pants", "price": 135, "image": "https://images.unsplash.com/photo-1594938298603-c8148c4dae35?w=400&h=500&fit=crop&q=80&sat=-30", "description": "Classic pleated front with cuffed hem", "rating": 4.5, "reviews": 178 }
				]
			},
			{
				"id": "store_4", "name": "Watches", "category": "watches",
				"items": [
					{ "id": "p19", "name": "Luxury Chronograph Watch", "price": 450, "image": "https://images.unsplash.com/photo-1523170335258-f5ed11844a49?w=400&h=500&fit=crop&q=80", "description": "Swiss-movement chronograph with sapphire crystal", "rating": 4.9, "reviews": 521 },
					{ "id": "p20", "name": "Minimalist Dress Watch", "price": 280, "image": "https://images.unsplash.com/photo-1524592094714-0f0654e20314?w=400&h=500&fit=crop&q=80", "description": "Slim profile, Italian leather strap, rose gold", "rating": 4.8, "reviews": 345 },
					{ "id": "p21", "name": "Diver's Automatic Watch", "price": 520, "image": "https://images.unsplash.com/photo-1547996160-81dfa63595aa?w=400&h=500&fit=crop&q=80", "description": "300m water-resistant automatic diver with ceramic bezel", "rating": 4.9, "reviews": 412 },
					{ "id": "p22", "name": "Classic Pilot Watch", "price": 375, "image": "https://images.unsplash.com/photo-1585123334904-845d60e97b29?w=400&h=500&fit=crop&q=80", "description": "Aviation-inspired with luminous hands and numerals", "rating": 4.7, "reviews": 267 },
					{ "id": "p23", "name": "Skeleton Tourbillon", "price": 890, "image": "https://images.unsplash.com/photo-1612817159949-195b6eb9e31a?w=400&h=500&fit=crop&q=80", "description": "Open-heart tourbillon movement, exhibition caseback", "rating": 4.9, "reviews": 189 },
					{ "id": "p24", "name": "Sport Chronometer", "price": 340, "image": "https://images.unsplash.com/photo-1539874754764-5a96559165b0?w=400&h=500&fit=crop&q=80", "description": "COSC-certified chronometer with tachymeter scale", "rating": 4.8, "reviews": 298 }
				]
			},
			{
				"id": "store_5", "name": "Footwear", "category": "footwear",
				"items": [
					{ "id": "p25", "name": "Italian Leather Loafers", "price": 220, "image": "https://images.unsplash.com/photo-1614252235316-8c857d38b5f4?w=400&h=500&fit=crop&q=80", "description": "Hand-stitched penny loafers in burnished leather", "rating": 4.9, "reviews": 264 },
					{ "id": "p26", "name": "Oxford Dress Shoes", "price": 285, "image": "https://images.unsplash.com/photo-1533867617858-e7b97e060509?w=400&h=500&fit=crop&q=80", "description": "Cap-toe Oxford in full-grain calfskin leather", "rating": 4.8, "reviews": 312 },
					{ "id": "p27", "name": "Chelsea Boots Black", "price": 245, "image": "https://images.unsplash.com/photo-1638247025967-b4e38f787b76?w=400&h=500&fit=crop&q=80", "description": "Sleek Chelsea boots with elastic gore panel", "rating": 4.7, "reviews": 198 },
					{ "id": "p28", "name": "Suede Desert Boots", "price": 175, "image": "https://images.unsplash.com/photo-1608256246200-53e635b5b65f?w=400&h=500&fit=crop&q=80", "description": "Classic desert boots in premium tan suede", "rating": 4.6, "reviews": 234 },
					{ "id": "p29", "name": "Monk Strap Shoes", "price": 265, "image": "https://images.unsplash.com/photo-1560343090-f0409e92791a?w=400&h=500&fit=crop&q=80", "description": "Double monk-strap in polished mahogany leather", "rating": 4.8, "reviews": 187 },
					{ "id": "p30", "name": "Premium White Sneakers", "price": 195, "image": "https://images.unsplash.com/photo-1549298916-b41d501d3772?w=400&h=500&fit=crop&q=80", "description": "Minimalist leather sneakers with rubber sole", "rating": 4.7, "reviews": 456 }
				]
			},
			{
				"id": "store_6", "name": "Outerwear", "category": "outerwear",
				"items": [
					{ "id": "p31", "name": "Cashmere Overcoat", "price": 595, "image": "https://images.unsplash.com/photo-1544923246-77307dd270b9?w=400&h=500&fit=crop&q=80", "description": "Full-length cashmere-wool blend overcoat in camel", "rating": 4.9, "reviews": 178 },
					{ "id": "p32", "name": "Leather Bomber Jacket", "price": 385, "image": "https://images.unsplash.com/photo-1551028719-00167b16eac5?w=400&h=500&fit=crop&q=80", "description": "Lambskin leather bomber with ribbed cuffs", "rating": 4.8, "reviews": 256 },
					{ "id": "p33", "name": "Quilted Field Jacket", "price": 245, "image": "https://images.unsplash.com/photo-1591047139829-d91aecb6caea?w=400&h=500&fit=crop&q=80", "description": "Diamond-quilted jacket with corduroy collar", "rating": 4.7, "reviews": 312 },
					{ "id": "p34", "name": "Wool Peacoat Navy", "price": 325, "image": "https://images.unsplash.com/photo-1548883354-94bcfe321cbb?w=400&h=500&fit=crop&q=80", "description": "Classic double-breasted peacoat in navy wool", "rating": 4.8, "reviews": 189 },
					{ "id": "p35", "name": "Trench Coat Beige", "price": 275, "image": "https://images.unsplash.com/photo-1608063615781-e2ef8c73d114?w=400&h=500&fit=crop&q=80", "description": "Water-repellent trench with belt and epaulettes", "rating": 4.6, "reviews": 234 },
					{ "id": "p36", "name": "Shearling Aviator Jacket", "price": 485, "image": "https://images.unsplash.com/photo-1520975954732-35dd22299614?w=400&h=500&fit=crop&q=80", "description": "Genuine shearling-lined aviator in dark brown", "rating": 4.9, "reviews": 145 }
				]
			},
			{
				"id": "store_7", "name": "Accessories", "category": "accessories",
				"items": [
					{ "id": "p37", "name": "Designer Sunglasses UV", "price": 185, "image": "https://images.unsplash.com/photo-1572635196237-14b3f281503f?w=400&h=500&fit=crop&q=80", "description": "Polarized acetate frames with UV400 protection", "rating": 4.8, "reviews": 156 },
					{ "id": "p38", "name": "Italian Leather Belt", "price": 95, "image": "https://images.unsplash.com/photo-1624222247344-550fb60583dc?w=400&h=500&fit=crop&q=80", "description": "Full-grain leather belt with brushed silver buckle", "rating": 4.7, "reviews": 423 },
					{ "id": "p39", "name": "Silk Pocket Square Set", "price": 65, "image": "https://images.unsplash.com/photo-1589756823695-278bc923a84d?w=400&h=500&fit=crop&q=80", "description": "Set of 4 premium silk pocket squares", "rating": 4.6, "reviews": 187 },
					{ "id": "p40", "name": "Cashmere Scarf Grey", "price": 125, "image": "https://images.unsplash.com/photo-1520903920243-00d872a2d1c9?w=400&h=500&fit=crop&q=80", "description": "100% cashmere scarf in heather grey", "rating": 4.8, "reviews": 234 },
					{ "id": "p41", "name": "Leather Card Holder", "price": 75, "image": "https://images.unsplash.com/photo-1627123424574-724758594e93?w=400&h=500&fit=crop&q=80", "description": "Slim RFID-blocking cardholder in Italian leather", "rating": 4.7, "reviews": 345 },
					{ "id": "p42", "name": "Gold Cufflinks Set", "price": 145, "image": "https://images.unsplash.com/photo-1590736969955-71cc94901144?w=400&h=500&fit=crop&q=80", "description": "18k gold-plated cufflinks with onyx inlay", "rating": 4.9, "reviews": 167 },
					{ "id": "p43", "name": "Leather Briefcase", "price": 320, "image": "https://images.unsplash.com/photo-1548036328-c9fa89d128fa?w=400&h=500&fit=crop&q=80", "description": "Full-grain leather briefcase with laptop compartment", "rating": 4.8, "reviews": 198 },
					{ "id": "p44", "name": "Premium Tie Collection", "price": 85, "image": "https://images.unsplash.com/photo-1598971457999-ca4ef48a9a71?w=400&h=500&fit=crop&q=80", "description": "Hand-woven silk tie in classic patterns", "rating": 4.6, "reviews": 278 }
				]
			},
			{
				"id": "store_8", "name": "Knitwear", "category": "knitwear",
				"items": [
					{ "id": "p45", "name": "Merino Wool V-Neck", "price": 115, "image": "https://images.unsplash.com/photo-1434389677669-e08b4cda3a97?w=400&h=500&fit=crop&q=80", "description": "Extra-fine merino wool sweater, lightweight", "rating": 4.7, "reviews": 234 },
					{ "id": "p46", "name": "Cashmere Crewneck", "price": 195, "image": "https://images.unsplash.com/photo-1578587018452-892bacefd3f2?w=400&h=500&fit=crop&q=80", "description": "Pure cashmere crewneck in charcoal grey", "rating": 4.9, "reviews": 189 },
					{ "id": "p47", "name": "Cable-Knit Turtleneck", "price": 135, "image": "https://images.unsplash.com/photo-1608991411845-024d4c4d2e59?w=400&h=500&fit=crop&q=80", "description": "Chunky cable-knit in cream wool blend", "rating": 4.6, "reviews": 167 },
					{ "id": "p48", "name": "Cardigan Zip-Front", "price": 145, "image": "https://images.unsplash.com/photo-1614252234498-1ab7ec24c5b7?w=400&h=500&fit=crop&q=80", "description": "Full-zip cardigan in brushed cotton", "rating": 4.7, "reviews": 145 },
					{ "id": "p49", "name": "Ribbed Mock Neck", "price": 98, "image": "https://images.unsplash.com/photo-1576566588028-4147f3842f27?w=400&h=500&fit=crop&q=80", "description": "Modern ribbed mock-neck pullover in navy", "rating": 4.5, "reviews": 198 },
					{ "id": "p50", "name": "Lambswool Sweater Vest", "price": 85, "image": "https://images.unsplash.com/photo-1591047139829-d91aecb6caea?w=400&h=500&fit=crop&q=85", "description": "Classic V-neck vest in lambswool, layering piece", "rating": 4.6, "reviews": 123 }
				]
			},
			{
				"id": "store_9", "name": "Grooming", "category": "grooming",
				"items": [
					{ "id": "p51", "name": "Luxury Cologne Set", "price": 165, "image": "https://images.unsplash.com/photo-1541643600914-78b084683601?w=400&h=500&fit=crop&q=80", "description": "Trio of artisan fragrances, woody & citrus notes", "rating": 4.8, "reviews": 412 },
					{ "id": "p52", "name": "Premium Shaving Kit", "price": 95, "image": "https://images.unsplash.com/photo-1621607512214-68297480165e?w=400&h=500&fit=crop&q=80", "description": "Safety razor, badger brush & sandalwood cream", "rating": 4.7, "reviews": 287 },
					{ "id": "p53", "name": "Beard Oil Collection", "price": 55, "image": "https://images.unsplash.com/photo-1608248543803-ba4f8c70ae0b?w=400&h=500&fit=crop&q=80", "description": "Organic beard oils in cedarwood & bergamot", "rating": 4.6, "reviews": 345 },
					{ "id": "p54", "name": "Face Serum Anti-Aging", "price": 78, "image": "https://images.unsplash.com/photo-1570194065650-d99fb4b38b17?w=400&h=500&fit=crop&q=80", "description": "Retinol & vitamin C serum for men", "rating": 4.5, "reviews": 198 },
					{ "id": "p55", "name": "Hair Pomade Matte", "price": 28, "image": "https://images.unsplash.com/photo-1585747860019-56756ea68de4?w=400&h=500&fit=crop&q=80", "description": "Strong hold matte finish pomade, natural", "rating": 4.7, "reviews": 456 },
					{ "id": "p56", "name": "Travel Grooming Set", "price": 125, "image": "https://images.unsplash.com/photo-1596462502278-27bfdc403348?w=400&h=500&fit=crop&q=80", "description": "Leather case with full grooming essentials", "rating": 4.8, "reviews": 167 }
				]
			},
			{
				"id": "store_10", "name": "Bags & Luggage", "category": "bags-luggage",
				"items": [
					{ "id": "p57", "name": "Leather Weekender Bag", "price": 285, "image": "https://images.unsplash.com/photo-1553062407-98eeb64c6a62?w=400&h=500&fit=crop&q=80", "description": "Full-grain leather duffle for weekend getaways", "rating": 4.9, "reviews": 234 },
					{ "id": "p58", "name": "Canvas Backpack", "price": 145, "image": "https://images.unsplash.com/photo-1622560480605-d83c853bc5c3?w=400&h=500&fit=crop&q=80", "description": "Waxed canvas backpack with leather trim", "rating": 4.7, "reviews": 312 },
					{ "id": "p59", "name": "Hardshell Carry-On", "price": 225, "image": "https://images.unsplash.com/photo-1565026057447-bc90a3dceb87?w=400&h=500&fit=crop&q=80", "description": "Lightweight polycarbonate carry-on with spinner wheels", "rating": 4.8, "reviews": 278 },
					{ "id": "p60", "name": "Messenger Bag Leather", "price": 195, "image": "https://images.unsplash.com/photo-1548036328-c9fa89d128fa?w=400&h=500&fit=crop&q=85", "description": "Crossbody messenger in distressed leather", "rating": 4.6, "reviews": 189 },
					{ "id": "p61", "name": "Garment Travel Bag", "price": 165, "image": "https://images.unsplash.com/photo-1581553680321-4fffae59fccd?w=400&h=500&fit=crop&q=80", "description": "Folding garment bag for suit travel", "rating": 4.7, "reviews": 145 },
					{ "id": "p62", "name": "Laptop Sleeve Premium", "price": 75, "image": "https://images.unsplash.com/photo-1603302576837-37561b2e2302?w=400&h=500&fit=crop&q=80", "description": "Padded leather laptop sleeve fits 13-15 inch", "rating": 4.5, "reviews": 367 }
				]
			}
		]
	};

	function formatCurrency(n) {
		return '$' + Math.round(n);
	}

	function escapeHtml(s) {
		return s.replace(/[&<>"']/g, c => ({
			'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
		})[c]);
	}

	function generateStars(rating) {
		const filled = Math.floor(rating);
		const empty = 5 - filled;
		return '⭐'.repeat(filled) + '☆'.repeat(empty);
	}

	// Load menu data from localStorage (admin changes) or use embedded data
	// Version check: clear stale cache if menu structure changed
	const MENU_VERSION = 'premium_mens_v4_offline';
	if (localStorage.getItem('shoclub_menu_version') !== MENU_VERSION) {
		localStorage.removeItem('shoclub_menu');
		localStorage.setItem('shoclub_menu_version', MENU_VERSION);
	}
	let activeMenuData = menuData;

	// Helper to map server menu format to embedded format
	function mapServerMenu(serverMenu) {
		return {
			stores: serverMenu.stores.map((s, i) => ({
				id: menuData.stores[i]?.id || ('store_' + (i + 1)),
				name: s.store || s.name || 'Store',
				category: s.category || '',
				items: (s.products || s.items || []).map((p, j) => ({
					id: menuData.stores[i]?.items?.[j]?.id || ('p' + (i * 10 + j + 1)),
					name: p.name,
					price: p.price,
					description: p.description,
					rating: p.rating || 4,
					reviews: p.reviews || 0,
					image: p.image || menuData.stores[i]?.items?.[j]?.image || ''
				}))
			}))
		};
	}

	// Try to load menu from server first, then menu.json directly (for file:// access)
	async function loadMenuFromServer() {
		// Try 1: Server API (works when Flask is running)
		try {
			const resp = await fetch('/admin/menu');
			if (resp.ok) {
				const serverMenu = await resp.json();
				if (serverMenu && serverMenu.stores && serverMenu.stores.length > 0) {
					activeMenuData = mapServerMenu(serverMenu);
					console.log('[menu] Loaded from server with images');
					return true;
				}
			}
		} catch (e) {
			console.log('[menu] Server API not available, trying menu.json directly...');
		}
		// Try 2: Direct menu.json fetch (works from file:// in some browsers)
		try {
			const resp2 = await fetch('menu.json');
			if (resp2.ok) {
				const fileMenu = await resp2.json();
				if (fileMenu && fileMenu.stores && fileMenu.stores.length > 0) {
					activeMenuData = mapServerMenu(fileMenu);
					console.log('[menu] Loaded from menu.json file directly');
					return true;
				}
			}
		} catch (e) {
			console.log('[menu] menu.json fetch failed, using embedded data with images');
		}
		return false;
	}

	function loadMenuDataFromStorage() {
		try {
			const stored = localStorage.getItem('shoclub_menu');
			if (stored) {
				activeMenuData = JSON.parse(stored);
				console.log('Loaded menu data from localStorage (admin changes)');
				return true;
			}
		} catch (e) {
			console.log('Could not load menu from localStorage: ' + e);
		}
		activeMenuData = menuData;
		return false;
	}

	// Load product images from localStorage (saved in admin mode)
	function loadStoredProductImages() {
		// Support both admin structure (store.products) and embedded structure (store.items)
		activeMenuData.stores.forEach((store, storeIdx) => {
			const items = store.items || store.products || [];
			items.forEach((item, itemIdx) => {
				const imageKey = 'shoclub_product_image_' + storeIdx + '_' + itemIdx;
				try {
					const storedImage = localStorage.getItem(imageKey);
					if (storedImage) {
						item.image = storedImage;
						console.log('Loaded product image from localStorage: ' + imageKey);
					}
				} catch (e) {
					console.log('Could not load image from localStorage: ' + e);
				}
			});
		});
	}

	// Load products from menu data (either localStorage or embedded)
	function loadProducts() {
		// Sync from window so external callers (nav panel) can update the filter
		if ('categoryPageFilter' in window) {
			categoryPageFilter = window.categoryPageFilter;
		}
		console.log('=== loadProducts() called ===');
		console.log('categoryPageFilter value:', categoryPageFilter);
		console.log('typeof categoryPageFilter:', typeof categoryPageFilter);

		allProducts = [];
		activeMenuData.stores.forEach((store, storeIdx) => {
			// Support both admin structure (store.products) and embedded structure (store.items)
			const items = store.items || store.products || [];
			const storeName = store.name || store.store || 'Store';
			console.log(`  Store ${storeIdx}: "${storeName}"`);

			items.forEach((item, itemIdx) => {
				// Ensure each product has a stable id so Add to Cart can find it
				if (!item.id) {
					item.id = `prod_${storeIdx}_${itemIdx}_${Math.random().toString(36).slice(2, 8)}`;
				}
				allProducts.push({
					id: item.id,
					name: item.name,
					price: item.price,
					description: item.description,
					category: store.category,
					categoryName: storeName,
					rating: item.rating || 4,
					reviews: item.reviews || 0,
					image: item.image || null
				});
			});
		});

		console.log('Total allProducts loaded:', allProducts.length);
		console.log('All unique categoryNames in data:', [...new Set(allProducts.map(p => p.categoryName))]);

		// Persist any generated ids back to localStorage so they remain stable
		try {
			localStorage.setItem('shoclub_menu', JSON.stringify(activeMenuData));
			console.log('Saved menu to localStorage');
		} catch (e) {
			// ignore storage errors
		}

		// Apply category filter if on category page (categoryPageFilter is set in HTML before scripts.js loads)
		if (typeof categoryPageFilter !== 'undefined' && categoryPageFilter) {
			console.log('=== CATEGORY PAGE MODE ===');
			console.log('categoryPageFilter:', JSON.stringify(categoryPageFilter));
			console.log('  Type:', typeof categoryPageFilter);
			console.log('  Length:', categoryPageFilter.length);
			console.log('  Equals "All"?', categoryPageFilter === 'All');

			const beforeCount = allProducts.length;

			if (categoryPageFilter === 'All') {
				filteredProducts = [...allProducts];
				console.log('Filter is "All" - showing all products');
			} else {
				// Debug: show what we're matching
				console.log(`Filtering for categoryName === "${categoryPageFilter}"`);
				const testMatches = allProducts.filter(p => {
					const matches = p.categoryName === categoryPageFilter;
					return matches;
				});
				console.log(`  Test: Found ${testMatches.length} matches`);

				filteredProducts = allProducts.filter(p => p.categoryName === categoryPageFilter);
			}

			console.log(`✓ Filtered from ${beforeCount} total products to ${filteredProducts.length} products`);
			if (filteredProducts.length > 0) {
				console.log('✓ First 3 filtered products:', filteredProducts.slice(0, 3).map(p => `${p.name} (${p.categoryName})`));
			} else {
				console.error('⚠️ WARNING: NO products match categoryName = "' + categoryPageFilter + '"');
				console.error('   Available categoryNames:', [...new Set(allProducts.map(p => p.categoryName))]);
			}

			const selectedEl = document.getElementById('selectedCategory');
			if (selectedEl) {
				selectedEl.textContent = categoryPageFilter;
				console.log('Set selectedCategory element to:', categoryPageFilter);
			}
			if (document.getElementById('categoryTitle')) {
				document.getElementById('categoryTitle').textContent = categoryPageFilter;
			}
		} else {
			// Show only 25 AI recommended products on homepage
			console.log('=== HOMEPAGE MODE (25 AI recommendations) ===');
			filteredProducts = allProducts.slice(0, 25);
			console.log('✓ Showing first 25 of', allProducts.length, 'total products');
			console.log('✓ Categories in these 25:', [...new Set(filteredProducts.map(p => p.categoryName))]);
			if (document.getElementById('selectedCategory')) {
				document.getElementById('selectedCategory').textContent = 'AI Recommendation';
			}
		}

		renderProducts();
		renderCategoryNav();
	}
	// Expose for external callers (nav panel category filter)
	window.loadProducts = loadProducts;

	function renderCategoryNav() {
		const navContainer = document.getElementById('categoryNav');
		const dropdownContainer = document.getElementById('categoryDropdown');
		const dropdownBtn = document.getElementById('categoryMenuBtn');
		if (!dropdownContainer) return;

		const categories = ['All', ...new Set(allProducts.map(p => p.categoryName))];

		// Populate dropdown menu with all categories
		dropdownContainer.innerHTML = categories.map(cat =>
			`<button class="category-dropdown-item" data-category="${cat}">${cat}</button>`
		).join('');

		dropdownContainer.querySelectorAll('.category-dropdown-item').forEach(item => {
			item.addEventListener('click', selectCategory);
		});

		// Toggle dropdown button
		if (dropdownBtn) {
			dropdownBtn.addEventListener('click', (e) => {
				e.stopPropagation();
				dropdownContainer?.classList.toggle('hidden');
			});
		}

		// Close dropdown when clicking outside
		document.addEventListener('click', (e) => {
			if (dropdownContainer && !dropdownContainer.contains(e.target) && dropdownBtn && !dropdownBtn.contains(e.target)) {
				dropdownContainer.classList.add('hidden');
			}
		});

		function selectCategory(e) {
			const btn = e.target.closest('[data-category]');
			if (!btn) return;

			const category = btn.dataset.category;

			// Close dropdown
			if (dropdownContainer) dropdownContainer.classList.add('hidden');

			// Map category names to their HTML pages
			const categoryPages = {
				'Suits & Blazers': 'category.html?category=Suits+%26+Blazers',
				'Dress Shirts': 'category.html?category=Dress+Shirts',
				'Denim & Trousers': 'category.html?category=Denim+%26+Trousers',
				'Watches': 'category.html?category=Watches',
				'Footwear': 'category.html?category=Footwear',
				'Outerwear': 'category.html?category=Outerwear',
				'Accessories': 'category.html?category=Accessories',
				'Knitwear': 'category.html?category=Knitwear',
				'Grooming': 'category.html?category=Grooming',
				'Bags & Luggage': 'category.html?category=Bags+%26+Luggage'
			};

			// Navigate to category page or category.html as fallback
			const page = categoryPages[category] || 'category.html?category=' + encodeURIComponent(category);
			window.location.href = page;
		}
	}

	function renderProducts() {
		const grid = document.getElementById('productGrid');
		if (!grid) return;

		if (filteredProducts.length === 0) {
			grid.innerHTML = '<div class="no-products">No products found</div>';
			return;
		}

		grid.innerHTML = filteredProducts.map(product => `
			<div class="product-card" data-id="${product.id}">
				<div class="product-image">
					<span class="img-indicator">1/1</span>
					${product.image ? `<img src="${product.image}" alt="${escapeHtml(product.name)}">` : '<div class="image-placeholder">📦</div>'}
				</div>
				<div class="product-info">
					<h3 class="product-name">${escapeHtml(product.name)}</h3>
					<div class="product-rating">
						<span class="stars">${generateStars(product.rating)}</span>
						<span class="reviews">(${product.reviews})</span>
					</div>
					<div class="product-price">${formatCurrency(product.price)}</div>
					<p class="product-desc">${escapeHtml(product.description)}</p>
					<button class="btn-primary add-to-cart-btn" data-id="${product.id}">Add to Bag</button>
				</div>
			</div>
		`).join('');

		// Open detail unless add-to-cart button was clicked
		grid.querySelectorAll('.product-card').forEach(card => {
			card.addEventListener('click', (e) => {
				if (!e.target.closest('.add-to-cart-btn')) {
					openProductDetail(card.dataset.id);
				}
			});
		});
	}

	// Event delegation for Add to Cart buttons (single reliable method)
	const productGridEl = document.getElementById('productGrid');
	if (productGridEl) {
		productGridEl.addEventListener('click', (e) => {
			try {
				const btn = e.target.closest('.add-to-cart-btn');
				if (!btn) return;
				e.stopPropagation();
				const id = btn.dataset.id;
				console.debug('Add-to-cart clicked, id=', id);
				if (!id) return;
				const product = allProducts.find(p => p.id === id);
				if (product) {
					console.debug('Found product for addToCart:', product.name);
					addToCart(product);
				} else {
					console.warn('Product not found for id', id);
				}
			} catch (err) {
				console.error('Error in productGrid click handler', err);
			}
		});
	}

	// Global helper for inline onclick
	window.addToCartById = function (id) {
		try {
			console.debug('addToCartById called for', id);
			const product = allProducts.find(p => p.id === id);
			if (product) addToCart(product);
			else console.warn('addToCartById: product not found', id);
		} catch (err) {
			console.error('Error in addToCartById', err);
		}
	};

	function applyFilters() {
		let filtered = [...filteredProducts];

		const maxPrice = parseInt(document.getElementById('priceFilter')?.value || 5000);
		filtered = filtered.filter(p => p.price <= maxPrice);

		const ratingCheckbox = document.querySelector('.rating-filter:checked');
		if (ratingCheckbox) {
			const minRating = parseInt(ratingCheckbox.value);
			filtered = filtered.filter(p => p.rating >= minRating);
		}

		filteredProducts = filtered;

		const sortBy = document.getElementById('sortBy')?.value || 'price-low';
		switch (sortBy) {
			case 'price-low':
				filteredProducts.sort((a, b) => a.price - b.price);
				break;
			case 'price-high':
				filteredProducts.sort((a, b) => b.price - a.price);
				break;
			case 'rating':
				filteredProducts.sort((a, b) => b.rating - a.rating);
				break;
		}

		renderProducts();
	}

	document.getElementById('priceFilter')?.addEventListener('change', (e) => {
		document.getElementById('priceLabel').textContent = formatCurrency(e.target.value);
		applyFilters();
	});

	document.querySelectorAll('.rating-filter').forEach(checkbox => {
		checkbox.addEventListener('change', applyFilters);
	});

	document.getElementById('sortBy')?.addEventListener('change', applyFilters);

	function openProductDetail(productId) {
		currentProduct = allProducts.find(p => p.id === productId);
		if (!currentProduct) return;

		const catEl = document.getElementById('detailCategory');
		if (catEl) catEl.textContent = 'SHOP / ' + (currentProduct.categoryName ? currentProduct.categoryName.toUpperCase().replace(/\s+/g, ' ') : 'ALL');
		document.getElementById('detailName').textContent = currentProduct.name;
		document.getElementById('detailRating').textContent = generateStars(currentProduct.rating);
		document.getElementById('detailReviews').textContent = currentProduct.reviews ? `(${currentProduct.reviews} reviews)` : '';
		document.getElementById('detailPrice').textContent = formatCurrency(currentProduct.price);
		document.getElementById('detailDescription').textContent = currentProduct.description || '';

		if (currentProduct.image) {
			document.getElementById('detailImage').src = currentProduct.image;
			document.getElementById('detailImage').classList.remove('hidden');
			document.getElementById('detailImagePlaceholder').classList.add('hidden');
		} else {
			document.getElementById('detailImage').classList.add('hidden');
			document.getElementById('detailImagePlaceholder').classList.remove('hidden');
		}

		document.getElementById('productDetailModal').classList.remove('hidden');
	}

	document.getElementById('productDetailModal')?.addEventListener('click', (e) => {
		if (e.target.id === 'productDetailModal' || e.target.classList.contains('modal-close')) {
			document.getElementById('productDetailModal').classList.add('hidden');
		}
	});

	// Add to cart button - attach listener only once
	const addToCartBtn = document.getElementById('addToCartBtn');
	if (addToCartBtn && !addToCartBtn._listenerAttached) {
		addToCartBtn.addEventListener('click', () => {
			if (currentProduct) {
				addToCart(currentProduct);
				document.getElementById('productDetailModal').classList.add('hidden');
			}
		});
		addToCartBtn._listenerAttached = true;
	}

	function addToCart(product) {
		try {
			console.debug('addToCart called for', product && product.id);
			const existing = cart.items.find(i => i.id === product.id);
			if (existing) {
				existing.qty++;
			} else {
				cart.items.push({
					id: product.id,
					name: product.name,
					price: product.price,
					qty: 1
				});
			}
			updateCartUI();
			showNotification('Added to cart!');
		} catch (err) {
			console.error('Error in addToCart:', err, product);
			alert('Unable to add to cart (see console).');
		}
	}

	function removeFromCart(productId) {
		cart.items = cart.items.filter(i => i.id !== productId);
		updateCartUI();
	}

	function changeQty(productId, delta) {
		const item = cart.items.find(i => i.id === productId);
		if (!item) return;
		item.qty = Math.max(0, item.qty + delta);
		if (item.qty === 0) removeFromCart(productId);
		else updateCartUI();
	}

	function calculateTotals() {
		const subtotal = cart.items.reduce((s, i) => s + i.price * i.qty, 0);
		const tax = subtotal * TAX_RATE;
		const total = subtotal + tax;
		return { subtotal, tax, total };
	}

	function updateCartUI() {
		const cartList = document.getElementById('cartList');
		const cartBadge = document.getElementById('cart-badge');
		const cartTotal = document.getElementById('cartTotal');

		const totalCount = cart.items.reduce((s, i) => s + i.qty, 0);
		if (cartBadge) cartBadge.textContent = totalCount;

		if (cartList) {
			if (cart.items.length === 0) {
				cartList.innerHTML = '<div class="empty-cart">Your cart is empty</div>';
			} else {
				cartList.innerHTML = cart.items.map(item => `
					<div class="cart-item">
						<div class="cart-item-info">
							<h4>${escapeHtml(item.name)}</h4>
							<div class="cart-item-price">${formatCurrency(item.price)} × ${item.qty}</div>
						</div>
						<div class="cart-item-actions">
							<button class="qty-btn qty-dec" data-id="${item.id}">−</button>
							<span class="qty">${item.qty}</span>
							<button class="qty-btn qty-inc" data-id="${item.id}">+</button>
							<button class="remove-btn" data-id="${item.id}">🗑️</button>
						</div>
					</div>
				`).join('');

				cartList.querySelectorAll('.qty-dec').forEach(btn => {
					btn.addEventListener('click', () => changeQty(btn.dataset.id, -1));
				});
				cartList.querySelectorAll('.qty-inc').forEach(btn => {
					btn.addEventListener('click', () => changeQty(btn.dataset.id, 1));
				});
				cartList.querySelectorAll('.remove-btn').forEach(btn => {
					btn.addEventListener('click', () => removeFromCart(btn.dataset.id));
				});
			}
		}

		if (cartTotal) {
			const totals = calculateTotals();
			cartTotal.textContent = formatCurrency(totals.total);
		}
	}

	function showNotification(message) {
		const notification = document.createElement('div');
		notification.className = 'notification';
		notification.textContent = message;
		document.body.appendChild(notification);
		setTimeout(() => notification.remove(), 2000);
	}

	// Ensure all header cart icons open the cart sidebar (some pages may have different header markup)
	document.querySelectorAll('#cart-toggle').forEach(el => {
		el.addEventListener('click', (e) => {
			e.stopPropagation();
			document.getElementById('cartSidebar').classList.remove('hidden');
		});
	});

	document.getElementById('cartClose')?.addEventListener('click', () => {
		document.getElementById('cartSidebar').classList.add('hidden');
	});

	document.getElementById('checkoutBtn')?.addEventListener('click', () => {
		if (cart.items.length === 0) {
			alert('Your cart is empty');
			return;
		}
		showPaymentModal();
	});

	function processCheckout(method = 'online', meta = {}) {
		const totals = calculateTotals();
		const now = new Date();
		const paymentId = 'PAY-' + Date.now();
		let userEmail = 'N/A';
		let userPhone = 'N/A';
		let userName = 'N/A';
		const loggedInUser = localStorage.getItem('shopHubLoggedIn');
		if (loggedInUser) {
			try {
				const user = JSON.parse(loggedInUser);
				userEmail = user.email || 'N/A';
				userPhone = user.phone || 'N/A';
				userName = user.username || user.name || userEmail || userPhone || 'N/A';
				if (user.email) {
					fetch('/send_otp', {
						method: 'POST',
						headers: { 'Content-Type': 'application/json' },
						body: JSON.stringify({
							email: user.email,
							otp: paymentId
						})
					}).catch(e => console.log('Email notification sent'));
				}
			} catch (e) { console.log('Could not send email'); }
		}

		// Payment object for main app
		const payment = {
			id: paymentId,
			timestamp: now.toLocaleString(),
			items: cart.items.map(i => ({ name: i.name, qty: i.qty, price: i.price })),
			subtotal: totals.subtotal,
			tax: totals.tax,
			total: totals.total,
			status: 'Completed',
			method: method,
			meta: meta
		};

		// Payment object for admin panel
		const adminPayment = {
			id: paymentId,
			user: userEmail !== 'N/A' ? userEmail : userName,
			amount: totals.total,
			date: now.toISOString(),
			status: 'Completed',
			method: method,
			meta: meta
		};

		// Order object for admin panel
		const adminOrder = {
			id: paymentId,
			user: userEmail !== 'N/A' ? userEmail : userName,
			items: cart.items.map(i => ({ name: i.name, qty: i.qty, price: i.price })),
			total: totals.total,
			date: now.toISOString(),
			status: 'Completed'
		};

		// Save to main app keys
		let payments = JSON.parse(localStorage.getItem('payments') || '[]');
		payments.push(payment);
		localStorage.setItem('payments', JSON.stringify(payments));

		let orders = JSON.parse(localStorage.getItem('orders') || '[]');
		orders.push(payment);
		localStorage.setItem('orders', JSON.stringify(orders));

		// Save to admin panel keys
		let shoclub_payments = JSON.parse(localStorage.getItem('shoclub_payments') || '[]');
		shoclub_payments.push(adminPayment);
		localStorage.setItem('shoclub_payments', JSON.stringify(shoclub_payments));

		let shoclub_orders = JSON.parse(localStorage.getItem('shoclub_orders') || '[]');
		shoclub_orders.push(adminOrder);
		localStorage.setItem('shoclub_orders', JSON.stringify(shoclub_orders));

		// Generate invoice
		const container = document.getElementById('printInvoice');
		const itemsHtml = cart.items.map(i => `
			<tr>
				<td>${escapeHtml(i.name)}</td>
				<td style="text-align:right">${i.qty}</td>
				<td style="text-align:right">${formatCurrency(i.price)}</td>
				<td style="text-align:right">${formatCurrency(i.price * i.qty)}</td>
			</tr>
		`).join('');

		container.innerHTML = `
			<div class="invoice luxury-invoice-print" style="padding:36px 32px 32px 32px;font-family:'Segoe UI',Tahoma,Geneva,Verdana,sans-serif;background:#181c2b;color:#f8f6f0;width:100%;max-width:600px;margin:auto;border-radius:18px;border:2.5px solid #d4af37;box-shadow:0 8px 32px 0 rgba(212,175,55,0.13);">
				<h2 style="margin-top:0;color:#d4af37;font-size:2.1em;letter-spacing:0.5px;font-weight:800;text-shadow:0 2px 8px #10152233;">&#129689; ShopHub — Invoice</h2>
				<div style="font-size:1em;color:#bfa76a;margin-bottom:8px;font-weight:500;">Payment ID: <span style='color:#fff;'>${payment.id}</span></div>
				<div style="font-size:1em;color:#bfa76a;margin-bottom:18px;font-weight:500;">Date: <span style='color:#fff;'>${payment.timestamp}</span></div>
				<table style="width:100%;border-collapse:collapse;margin:18px 0 10px 0;background:#101522;border-radius:12px;overflow:hidden;">
					<thead>
						<tr style="border-bottom:2.5px solid #d4af37;background:#181c2b;">
							<th style="text-align:left;padding:12px 8px;color:#d4af37;font-size:1.08em;font-weight:700;">Item</th>
							<th style="text-align:right;padding:12px 8px;color:#d4af37;font-size:1.08em;font-weight:700;">Qty</th>
							<th style="text-align:right;padding:12px 8px;color:#d4af37;font-size:1.08em;font-weight:700;">Price</th>
							<th style="text-align:right;padding:12px 8px;color:#d4af37;font-size:1.08em;font-weight:700;">Total</th>
						</tr>
					</thead>
					<tbody>
						${itemsHtml}
					</tbody>
					<tfoot style="border-top:2.5px solid #d4af37;">
						<tr>
							<td colspan="3" style="text-align:right;padding:10px 8px;color:#bfa76a;font-weight:600;">Subtotal:</td>
							<td style="text-align:right;padding:10px 8px;color:#fff;font-weight:600;">${formatCurrency(totals.subtotal)}</td>
						</tr>
						<tr>
							<td colspan="3" style="text-align:right;padding:10px 8px;color:#bfa76a;font-weight:600;">Tax (5%):</td>
							<td style="text-align:right;padding:10px 8px;color:#fff;font-weight:600;">${formatCurrency(totals.tax)}</td>
						</tr>
						<tr style="border-top:2.5px solid #d4af37;border-bottom:2.5px solid #d4af37;">
							<td colspan="3" style="text-align:right;padding:14px 8px;color:#d4af37;font-weight:800;font-size:1.18em;background:#181c2b;">Grand Total:</td>
							<td style="text-align:right;padding:14px 8px;color:#fff;font-weight:800;font-size:1.18em;background:#181c2b;">${formatCurrency(totals.total)}</td>
						</tr>
					</tfoot>
				</table>
				<div style="margin-top:24px;font-size:1em;color:#d4af37;text-align:center;font-weight:600;">&#10003; Payment Successful</div>
				<div style="margin-top:10px;font-size:0.98em;color:#bfa76a;text-align:center;">Thank you for shopping at <span style='color:#d4af37;font-weight:700;'>ShopHub</span>!</div>
			</div>
		`;

		container.classList.add('hidden');

		setTimeout(() => {
			cart.items = [];
			updateCartUI();
			document.getElementById('cartSidebar').classList.add('hidden');
			container.classList.remove('hidden');
			window.print();
			container.classList.add('hidden');
			alert('Order placed successfully! Invoice has been printed.');
		}, 100);
	}

	// Payment modal handlers
	function showPaymentModal() {
		const modal = document.getElementById('paymentModal');
		if (!modal) {
			// fallback: prompt
			const method = prompt('Choose payment method: card / qr / cod', 'card');
			processCheckout(method || 'card');
			return;
		}
		modal.classList.remove('hidden');
		// hide QR container initially
		document.getElementById('qrContainer').style.display = 'none';
	}

	function hidePaymentModal() {
		const modal = document.getElementById('paymentModal');
		modal && modal.classList.add('hidden');
	}

	// Generate a simple QR image URL (uses Google Chart API)
	function generateQrForPayment(paymentObj) {
		try {
			const text = encodeURIComponent(JSON.stringify(paymentObj));
			// size 300x300
			return `https://chart.googleapis.com/chart?cht=qr&chs=300x300&chl=${text}`;
		} catch (e) {
			console.error('Failed to generate QR', e);
			return '';
		}
	}

	// Wire up payment modal buttons
	document.addEventListener('click', (e) => {
		if (e.target && e.target.id === 'paymentModalClose') hidePaymentModal();
		if (e.target && e.target.id === 'cancelPaymentBtn') hidePaymentModal();
		if (e.target && e.target.id === 'confirmPaymentBtn') {
			// read selected method
			const sel = document.querySelector('input[name="paymentMethod"]:checked');
			const method = sel ? sel.value : 'card';
			if (method === 'qr') {
				// generate QR for user to scan then mark payment as QR (simulate confirmation)
				const totals = calculateTotals();
				const tmp = { id: 'QR-' + Date.now(), total: totals.total, timestamp: new Date().toISOString() };
				const qrUrl = generateQrForPayment(tmp);
				const qrImg = document.getElementById('paymentQr');
				const qrText = document.getElementById('qrText');
				document.getElementById('qrContainer').style.display = 'block';
				qrImg.src = qrUrl;
				qrText.textContent = `Payment ID: ${tmp.id} — Amount: ${formatCurrency(tmp.total)}`;
				// After showing QR allow user to click Confirm again to finalize (we'll attach a second click behavior)
				// Change button text to 'I have paid' to simulate confirmation
				const btn = document.getElementById('confirmPaymentBtn');
				btn.textContent = 'I have paid';
				btn.onclick = () => {
					// finalize
					processCheckout('qr', { qrId: tmp.id, qrUrl: qrUrl });
					btn.textContent = 'Confirm Payment';
					btn.onclick = null; // restore normal behavior
					hidePaymentModal();
				};
			} else {
				hidePaymentModal();
				processCheckout(method === 'cod' ? 'cod' : 'online');
			}
		}
	});

	document.getElementById('search')?.addEventListener('input', (e) => {
		const query = (e.target.value || '').toLowerCase().trim();

		// Start with the appropriate base set of products
		let baseProducts = allProducts;
		if (typeof categoryPageFilter !== 'undefined' && categoryPageFilter) {
			// On a category page: only search within that category
			baseProducts = allProducts.filter(p => p.categoryName === categoryPageFilter);
		} else {
			// On homepage: only search within recommended 25 products
			baseProducts = allProducts.slice(0, 25);
		}

		// Filter by search query
		if (!query) {
			filteredProducts = [...baseProducts];
		} else {
			filteredProducts = baseProducts.filter(p =>
				(p.name || '').toLowerCase().includes(query) ||
				(p.description || '').toLowerCase().includes(query)
			);
		}
		renderProducts();
	});

	// Initialize — try server first (has real images), fallback to localStorage
	(async function init() {
		const fromServer = await loadMenuFromServer();
		if (!fromServer) {
			loadMenuDataFromStorage();
		}
		loadStoredProductImages();
		loadProducts();
		updateCartUI();
	})();
});

// AI Help Functions
function aiHelp(type) {
	const responseBox = document.getElementById('aiResponseBox');
	const responseText = document.getElementById('aiResponse');
	const messageInput = document.getElementById('aiMessageInput');
	let message = '';

	switch (type) {
		case 'recommendations':
			message = '💡 <strong>Top Recommendations for You:</strong><br><br>' +
				'📱 Electronics: Smartwatch (4.6★)<br>' +
				'👕 Fashion: Casual Shirt (4.5★)<br>' +
				'🏠 Home: Pillow Set (4.8★)<br>' +
				'📚 Books: Fiction Novel (4.6★)<br><br>' +
				'<em>Use search or categories to explore more!</em>';
			break;

		case 'bestsellers':
			message = '⭐ <strong>Best Selling Products:</strong><br><br>' +
				'🥇 #1: Pillow Set - 4.8 rating<br>' +
				'🥈 #2: Lehenga - 4.8 rating<br>' +
				'🥉 #3: Gown - 4.8 rating<br>' +
				'🏅 #4: Cooking Book - 4.8 rating<br><br>' +
				'<em>These are customer favorites!</em>';
			break;

		case 'faq':
			message = '❓ <strong>Frequently Asked Questions:</strong><br><br>' +
				'<strong>Q: What\'s the shipping time?</strong><br>' +
				'A: Free delivery above ₹500<br><br>' +
				'<strong>Q: Can I return items?</strong><br>' +
				'A: Yes, 7-day returns policy<br><br>' +
				'<strong>Q: How to track my order?</strong><br>' +
				'A: Check admin panel for order history<br><br>' +
				'<em>More help? Chat with us!</em>';
			break;

		case 'chat':
			messageInput.style.display = 'flex';
			document.getElementById('aiUserMessage').focus();
			return;
	}

	responseText.innerHTML = message;
	responseBox.classList.remove('hidden');
	messageInput.style.display = 'none';
	responseBox.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function sendAiMessage() {
	const userInput = document.getElementById('aiUserMessage').value.trim();
	if (!userInput) return;

	const responseBox = document.getElementById('aiResponseBox');
	const responseText = document.getElementById('aiResponse');
	const messageInput = document.getElementById('aiMessageInput');

	const message = '💬 <strong>Your Question:</strong><br>' + escapeHtml(userInput) + '<br><br>' +
		'<strong>AI Response:</strong><br>' +
		'Thank you for your question! Our customer support team will help you shortly. ' +
		'For immediate assistance, please contact us via email or check our FAQ section.';

	responseText.innerHTML = message;
	responseBox.classList.remove('hidden');
	messageInput.style.display = 'none';
	document.getElementById('aiUserMessage').value = '';
	responseBox.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function closeAiResponse() {
	document.getElementById('aiResponseBox').classList.add('hidden');
	document.getElementById('aiMessageInput').style.display = 'none';
}

// Add escapeHtml function if not already defined
function escapeHtml(text) {
	if (typeof escapeHtml !== 'undefined') return text;
	const map = {
		'&': '&amp;',
		'<': '&lt;',
		'>': '&gt;',
		'"': '&quot;',
		"'": '&#39;'
	};
	return text.replace(/[&<>"']/g, m => map[m]);
}

function toggleMenu() {
	const menu = document.getElementById('menu');
	if (menu) {
		menu.classList.toggle('hidden');
	}
}

// AI Chat Function
function openAIChat() {
	const userMessage = prompt('What product are you looking for? (e.g., "Men\'s jacket", "Wireless headphones")');
	if (userMessage && userMessage.trim()) {
		// Search products based on user input
		const searchInput = document.getElementById('search');
		if (searchInput) {
			searchInput.value = userMessage;
			// Trigger search
			const searchBtn = document.getElementById('searchBtn');
			if (searchBtn) {
				searchBtn.click();
			}
		}
		alert(`🤖 ShopHub AI: Great choice! I found products related to "${userMessage}". Check the results below!`);
	}
}

