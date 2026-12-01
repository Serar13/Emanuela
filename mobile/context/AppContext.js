import React, { createContext, useState, useContext, useEffect } from 'react';
import { Alert, useColorScheme } from 'react-native';
import { auth, db } from '../firebase';
import { 
  signInWithEmailAndPassword, 
  createUserWithEmailAndPassword, 
  signOut, 
  onAuthStateChanged,
  sendPasswordResetEmail,
  GoogleAuthProvider,
  FacebookAuthProvider,
  OAuthProvider
} from 'firebase/auth';
import {
  doc,
  addDoc,
  setDoc,
  getDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  collection,
  query,
  where,
  serverTimestamp
} from 'firebase/firestore';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { COLLECTIONS } from '../services/collections';
import {
  getActiveProducts,
  getActiveCategories,
  getActivePromotions,
  getActiveLocations,
  getUserReservations,
  createOrder,
  createReservation,
  checkReservationConflict
} from '../services/firestore';
import { buildPickupQrPayload, createPickupCredentials } from '../services/orderVerification';
import { registerForPushNotifications } from '../services/notificationService';
import { PASSWORD_RESET_ACTION_SETTINGS } from '../services/passwordReset';
import { DEFAULT_ORDER_SETTINGS, getDeliveryAvailability } from '../services/deliveryAvailability';
import { DEFAULT_SEASONAL_CAMPAIGN } from '../services/seasonalCampaign';

// Map a Firestore promotion doc to the shape the Offers UI expects.
const mapPromotionToOffer = (p) => {
  const category = p.category || (p.exclusive ? 'secret' : 'flash');
  return {
    ...p,
    id: p.id,
    title: p.title || '',
    desc: p.description || '',
    code: p.code || '',
    expiry: p.expiry || '',
    isNew: p.isNew !== undefined ? p.isNew : true,
    category
  };
};

// Map a Firestore product doc to the shape the menu/cart UI expects.
const mapProduct = (p) => ({
  id: p.id,
  name: p.name || '',
  desc: p.description || '',
  description: p.description || '',
  price: typeof p.price === 'number' ? p.price : Number(p.price) || 0,
  category: p.categoryId || p.category || 'prajituri',
  categoryId: p.categoryId || '',
  unit: p.unit || '',
  weight: p.weight || '',
  // Resolve seeded site assets to a public URL while preserving remote catalog images.
  imageUrl: p.imageUrl?.startsWith('/') ? `https://laborator-emanuela.web.app${p.imageUrl}` : (p.imageUrl || ''),
  oldPrice: Number(p.oldPrice) || 0,
  availability: p.availability || 'available'
});

// Map a Firestore reservation doc to the shape the Reservations UI expects.
const mapReservation = (r) => ({
  id: r.id,
  location: r.locationName || r.location || '',
  locationId: r.locationId || '',
  tableId: r.tableId || '',
  table: r.tableLabel || r.table || '',
  date: r.dateLabel || (r.date && r.time ? `${r.date}, la ora ${r.time}` : (r.date || '')),
  rawDate: r.date || '',
  time: r.time || '',
  guests: r.guests || 0,
  status: r.status === 'confirmed' ? 'Confirmată'
    : r.status === 'cancelled' ? 'Anulată'
    : r.status === 'pending' ? 'În așteptare'
    : (r.status || 'În așteptare'),
  preOrder: Array.isArray(r.items) ? r.items : (r.preOrder || [])
});

const AppContext = createContext();

export const THEME_COLORS = {
  light: {
    bg: '#FFF8F2',
    cardBg: '#ffffff',
    text: '#241A1C',
    textMuted: '#7c6060',
    border: '#f0e0e8',
    gold: '#E92D79',
    goldMuted: 'rgba(233, 45, 121, 0.10)',
    champagne: '#F2BF78',
    inputBg: '#fdf0f4',
    statusBar: 'dark-content'
  },
  dark: {
    bg: '#1a0e12',
    cardBg: '#251318',
    text: '#f6f0f2',
    textMuted: '#b09099',
    border: '#3d1e28',
    gold: '#E92D79',
    goldMuted: 'rgba(233, 45, 121, 0.15)',
    champagne: '#F2BF78',
    inputBg: '#3d1e28',
    statusBar: 'light-content'
  }
};

const TRANSLATIONS = {
  ro: {
    all: "Toate",
    password: "Parolă",
    menu: "Meniu",
    aboutUsTitle: "Despre Noi",
    aboutUsText: "Laborator Emanuela s-a născut din dragostea pentru detaliu și pasiunea pentru prăjiturelele bine făcute. De la torturi elaborate pentru nunți și botezuri, până la prăjiturelele fine la pahar — fiecare comandă este pregătită cu grijă în laboratorul nostru din Târgu Mureș.\n\nNu facem compromisuri cu ingredientele: frișcă proaspătă, ciocolată de calitate și fructe naturale în fiecare produs.\n\nMotto-ul nostru: 'Lingurițe de bunătate!'",
    loyalty: "Fidelitate",
    reservations: "Rezervări",
    orderPickup: "Comandă",
    profile: "Profil",
    offers: "Oferte",
    menuCatalog: "Catalog Meniu",
    loyaltyClub: "Club Fidelitate",
    bookTable: "Rezervă o Masă",
    orderPickupTitle: "Comandă & Ridică",
    myWallet: "Portofelul Meu",
    exclusiveOffers: "Oferte Exclusive",
    profileTitle: "Profilul Meu",
    fullName: "Nume Complet",
    email: "Adresă Email",
    phone: "Număr Telefon",
    editProfile: "Editează Profilul",
    deleteAccount: "Șterge Contul",
    logout: "Deconectare Cont",
    saveChanges: "Salvează Modificările",
    cancel: "Anulează",
    delete: "Șterge",
    confirmDelete: "Ștergere Cont",
    confirmDeleteDesc: "Ești sigur că vrei să-ți ștergi contul definitiv? Toate datele tale, soldul din portofel și rezervările active vor fi pierdute.",
    accountDeleted: "Cont Șters",
    accountDeletedDesc: "Contul tău a fost șters cu succes.",
    walletTitle: "Portofel Digital",
    digitalWalletCard: "Card Portofel Digital",
    walletBalance: "Soldul tău digital",
    topUpWallet: "Alimentează Portofelul",
    vouchersAndActiveGifts: "Vouchere și Cadouri Active",
    sendGiftCard: "Trimite un Card Cadou digital",
    recipientName: "Nume Destinatar:",
    giftAmount: "Suma Cadou (RON):",
    giftMessage: "Mesaj Personalizat (Opțional):",
    sendGiftButton: "Cumpără și Trimite Cadoul",
    insufficientFunds: "Sold Insuficient",
    giftSent: "Card Cadou Trimis!",
    topUpSuccess: "Alimentare Reușită",
    error: "Eroare",
    pleaseFillFields: "Vă rugăm să completați toate câmpurile.",
    welcomeFamily: "Bine ai venit în familia Laborator Emanuela!",
    stampNotice: "Cumpără 9 produse și al 10-lea este GRATUIT!",
    themeMode: "Mod Întunecat",
    darkMode: "Mod Întunecat",
    stampsLeftText: "produse până la următoarea prăjitură cadou!",
    chooseLocation: "Alege Locația:",
    chooseDay: "Alege Ziua:",
    timeSlot: "Interval Orar:",
    guestsNum: "Număr Persoane:",
    availableTables: "Mese Disponibile la",
    bookTableButton: "Confirmă Rezervarea Mesei",
    activeReservations: "Rezervările Tale Active",
    noActiveReservations: "Nu ai nicio rezervare activă momentan.",
    confirmReservationTitle: "Rezervare Confirmată!",
    tableAvailable: "Liberă",
    tableSelected: "Selectată",
    tableBooked: "Ocupată",
    selectAvailableTableError: "Te rugăm să selectezi o masă disponibilă!",
    preOrderTitle: "Adaugă o Pre-Comandă (Opțional):",
    preOrderDesc: "Rezervă sortimentele preferate pentru a fi pregătite la masă.",
    preOrderAdd: "Adaugă în pre-comandă",
    preOrderAdded: "Adăugat",
    needAccountTitle: "Ai nevoie de cont",
    needAccountDesc: "Creează un cont sau conectează-te pentru a continua.",
    connectOrRegister: "Conectare / Cont nou",
    birthdayVoucherTitle: "Felie Cadou de Ziua Ta! 🎂",
    birthdayVoucherDesc: "O prăjitură din orice sortiment din meniu, gratuită.",
    voucherScannedTitle: "Voucher scanat",
    voucherScannedDesc: "Voucherul tău pentru o prăjitură cadou a fost activat și trimis către scaner! Arată acest ecran personalului.",
    giftDescription: "Surprinde-ți prietenii cu un card valoric direct pe contul lor de client!",
    appSettings: "Setări Aplicație",
    emptyVouchers: "Nu ai alte vouchere active momentan.",
    connectingOrRegistering: "Autentifică-te pentru a plasa comanda",
    cconnect: "Conectare",
    cnew: "Cont nou",
    loadingCakes: "Se încarcă bunătățile din laborator...",
    vipPointsLabel: "Puncte VIP",
    secretBadge: "Secret",
    addedToCart: "Adăugat în coș!",
    cartTitle: "Coșul Tău",
    cartEmpty: "Coșul tău este gol.",
    checkoutButton: "Trimite Comanda",
    pickupLoc: "Locație Ridicare:",
    pickupTimeLabel: "Timp Pregătire:",
    continueAsGuest: "Înapoi la meniu",
    locationLayoutTitle: "Schița Locației",
    view3D: "Vizualizare 3D",
    viewTopDown: "Vedere de sus",
    guestTitle: "Vizitator",
    guestSubtitle: "Conectează-te pentru a-ți activa portofelul digital, cardul de loialitate și a rezerva mese.",
    lockedFeatureTitle: "Secțiune Blocată",
    lockedFeatureDesc: "Această secțiune este destinată clienților cu cont. Conectează-te sau creează un cont în câteva secunde!"
  },
  en: {
    all: "All",
    password: "Password",
    menu: "Menu",
    aboutUsTitle: "About Us",
    aboutUsText: "For almost 20 years, Laborator Emanuela has grown as a family business built around carefully prepared desserts and long-term customer relationships. Today, our products are available in Târgu Mureș and Câmpia Turzii, including the Emanuela Experience concept in central Târgu Mureș.\n\nWe create cakes, individual desserts and candy bars for everyday moments and special events. Our motto is: 'Sweet spoonfuls of goodness!'",
    loyalty: "Loyalty",
    reservations: "Bookings",
    orderPickup: "Order",
    profile: "Profile",
    offers: "Offers",
    menuCatalog: "Menu Catalog",
    loyaltyClub: "Loyalty Club",
    bookTable: "Book a Table",
    orderPickupTitle: "Order & Pick Up",
    myWallet: "My Wallet",
    exclusiveOffers: "Exclusive Offers",
    profileTitle: "My Profile",
    fullName: "Full Name",
    email: "Email Address",
    phone: "Phone Number",
    editProfile: "Edit Profile",
    deleteAccount: "Delete Account",
    logout: "Log Out",
    saveChanges: "Save Changes",
    cancel: "Cancel",
    delete: "Delete",
    confirmDelete: "Delete Account",
    confirmDeleteDesc: "Are you sure you want to permanently delete your account? All your data, wallet balance, and active reservations will be lost.",
    accountDeleted: "Account Deleted",
    accountDeletedDesc: "Your account has been successfully deleted.",
    walletTitle: "Digital Wallet",
    digitalWalletCard: "Digital Wallet Card",
    walletBalance: "Your digital balance",
    topUpWallet: "Top Up Wallet",
    vouchersAndActiveGifts: "Active Vouchers & Gifts",
    sendGiftCard: "Send a digital Gift Card",
    recipientName: "Recipient Name:",
    giftAmount: "Gift Amount (RON):",
    giftMessage: "Personalized Message (Optional):",
    sendGiftButton: "Buy and Send Gift",
    insufficientFunds: "Insufficient Balance",
    giftSent: "Gift Card Sent!",
    topUpSuccess: "Top Up Successful",
    error: "Error",
    pleaseFillFields: "Please fill in all fields.",
    welcomeFamily: "Welcome to the Laborator Emanuela family!",
    stampNotice: "Buy 9 slices and the 10th is FREE!",
    themeMode: "Dark Mode",
    darkMode: "Dark Mode",
    stampsLeftText: "products left until your next complimentary dessert!",
    chooseLocation: "Choose Location:",
    chooseDay: "Choose Day:",
    timeSlot: "Time Slot:",
    guestsNum: "Number of Guests:",
    availableTables: "Available Tables in",
    bookTableButton: "Confirm Table Reservation",
    activeReservations: "Your Active Reservations",
    noActiveReservations: "You have no active reservations at the moment.",
    confirmReservationTitle: "Reservation Confirmed!",
    tableAvailable: "Available",
    tableSelected: "Selected",
    tableBooked: "Occupied",
    selectAvailableTableError: "Please select an available table!",
    preOrderTitle: "Add a Pre-Order (Optional):",
    preOrderDesc: "Reserve your favorite items to be ready at the table.",
    preOrderAdd: "Add to pre-order",
    preOrderAdded: "Added",
    needAccountTitle: "Account Required",
    needAccountDesc: "Create an account or log in to continue.",
    connectOrRegister: "Login / New Account",
    birthdayVoucherTitle: "Birthday Gift Slice! 🎂",
    birthdayVoucherDesc: "A complimentary dessert from the menu.",
    voucherScannedTitle: "Voucher Scanned",
    voucherScannedDesc: "Your complimentary dessert voucher has been activated! Show this screen to our staff.",
    giftDescription: "Surprise your friends with a gift card value directly to their account!",
    appSettings: "App Settings",
    emptyVouchers: "You have no other active vouchers at the moment.",
    connectingOrRegistering: "Log in to place your order",
    cconnect: "Log In",
    cnew: "New Account",
    loadingCakes: "Loading delicious assortments...",
    vipPointsLabel: "VIP Points",
    secretBadge: "Secret",
    addedToCart: "Added to cart!",
    cartTitle: "Your Cart",
    cartEmpty: "Your cart is empty.",
    checkoutButton: "Submit Order",
    pickupLoc: "Pickup Location:",
    pickupTimeLabel: "Preparation Time:",
    continueAsGuest: "Back to Menu",
    locationLayoutTitle: "Location Layout",
    view3D: "3D View",
    viewTopDown: "Top-Down View",
    guestTitle: "Guest",
    guestSubtitle: "Log in to activate your digital wallet, loyalty card, and book tables.",
    lockedFeatureTitle: "Locked Section",
    lockedFeatureDesc: "This section is reserved for registered clients. Log in or create an account in seconds!"
  },
  hu: {
    all: "Összes",
    password: "Jelszó",
    menu: "Menü",
    aboutUsTitle: "Rólunk",
    aboutUsText: "A Laborator Emanuela közel 20 éve családi vállalkozásként fejlődik, gondosan készített desszertekre és tartós ügyfélkapcsolatokra építve. Termékeink ma Marosvásárhelyen és Aranyosgyéresen érhetők el, köztük a marosvásárhelyi Emanuela Experience koncepcióban.\n\nTortákat, egyedi desszerteket és candy bar kínálatot készítünk hétköznapokra és különleges eseményekre. Mottónk: 'Édes kanalak a boldogságért!'",
    loyalty: "Hűség",
    reservations: "Foglalások",
    orderPickup: "Rendelés",
    profile: "Profil",
    offers: "Ajánlatok",
    menuCatalog: "Menü Katalógus",
    loyaltyClub: "Hűség Klub",
    bookTable: "Asztalfoglalás",
    orderPickupTitle: "Rendelj és vedd át",
    myWallet: "Pénztárcám",
    exclusiveOffers: "Exkluzív Ajánlatok",
    profileTitle: "Profilom",
    fullName: "Teljes Név",
    email: "E-mail Cím",
    phone: "Telefonszám",
    editProfile: "Profil szerkesztése",
    deleteAccount: "Fiók Törlése",
    logout: "Kijelentkezés",
    saveChanges: "Módosítások Mentése",
    cancel: "Mégse",
    delete: "Törlés",
    confirmDelete: "Fiók törlése",
    confirmDeleteDesc: "Biztosan véglegesen törölni szeretné a fiókját? Minden adata, a pénztárca egyenlege és az aktív foglalásai elvesznek.",
    accountDeleted: "Fiók Törölve",
    accountDeletedDesc: "A fiókját sikeresen töröltük.",
    walletTitle: "Digitális Pénztárca",
    digitalWalletCard: "Digitális Pénztárca Kártya",
    walletBalance: "Digitális egyenleged",
    topUpWallet: "Pénztárca Feltöltése",
    vouchersAndActiveGifts: "Aktív Utalványok & Ajándékok",
    sendGiftCard: "Digitális Ajándékkártya Küldése",
    recipientName: "Címzett Neve:",
    giftAmount: "Ajándék Összege (RON):",
    giftMessage: "Személyre szabott Üzenet (Opcionális):",
    sendGiftButton: "Vásárlás és Ajándék Küldése",
    insufficientFunds: "Elégtelen Egyenleg",
    giftSent: "Ajándékkártya Elküldve!",
    topUpSuccess: "Sikeres Feltöltés",
    error: "Hiba",
    pleaseFillFields: "Kérjük, töltse ki az összes mezőt.",
    welcomeFamily: "Üdvözöljük a Laborator Emanuela családban!",
    stampNotice: "Vásároljon 9 szeletet, a 10. INGYENES!",
    themeMode: "Sötét Mód",
    darkMode: "Sötét Mód",
    stampsLeftText: "termék van hátra a következő ajándék desszertig!",
    chooseLocation: "Válassz Helyszínt:",
    chooseDay: "Válassz Napot:",
    timeSlot: "Idősáv:",
    guestsNum: "Személyek Száma:",
    availableTables: "Szabad Asztalok itt:",
    bookTableButton: "Asztalfoglalás Megerősítése",
    activeReservations: "Aktív Foglalásaid",
    noActiveReservations: "Jelenleg nincs aktív foglalásod.",
    confirmReservationTitle: "Foglalás Megerősítve!",
    tableAvailable: "Szabad",
    tableSelected: "Kiválasztott",
    tableBooked: "Foglalt",
    selectAvailableTableError: "Kérjük, válasszon egy szabad asztalt!",
    preOrderTitle: "Előrendelés Hozzáadása (Opcionális):",
    preOrderDesc: "Foglalja le kedvenc szeleteit, hogy az asztalhoz érkezve készen álljanak.",
    preOrderAdd: "Hozzáadás az előrendeléshez",
    preOrderAdded: "Hozzáadva",
    needAccountTitle: "Fiók Szükséges",
    needAccountDesc: "Hozzon létre egy fiókot vagy jelentkezzen be a folytatáshoz.",
    connectOrRegister: "Bejelentkezés / Új Fiók",
    birthdayVoucherTitle: "Születésnapi Ajándék Szelet! 🎂",
    birthdayVoucherDesc: "Egy ingyenes szelet bármelyik sajttortából a menüről.",
    voucherScannedTitle: "Utalvány Beolvasva",
    voucherScannedDesc: "Az ingyenes sajttorta utalványát aktiváltuk! Mutassa meg ezt a képernyőt a pincérnek.",
    giftDescription: "Lepje meg barátait egy ajándékkártyával közvetlenül a fiókjukba!",
    appSettings: "Alkalmazás Beállítások",
    emptyVouchers: "Jelenleg nincs más aktív utalványod.",
    connectingOrRegistering: "Jelentkezzen be a rendelés leadásához",
    cconnect: "Bejelentkezés",
    cnew: "Új Fiók",
    loadingCakes: "Ízletes választék betöltése...",
    vipPointsLabel: "VIP Pontok",
    secretBadge: "Titkos",
    addedToCart: "Kosárhoz adva!",
    cartTitle: "Kosarad",
    cartEmpty: "A kosarad üres.",
    checkoutButton: "Rendelés Leadása",
    pickupLoc: "Átvétel Helyszíne:",
    pickupTimeLabel: "Elkészítési Idő:",
    continueAsGuest: "Vissza a menühöz",
    locationLayoutTitle: "Helyszín Alaprajza",
    view3D: "3D Nézet",
    viewTopDown: "Felülnézet",
    guestTitle: "Vendég",
    guestSubtitle: "Jelentkezzen be a digitális pénztárca, a hűségkártya aktiválásához és az asztalfoglaláshoz.",
    lockedFeatureTitle: "Zárolt szakasz",
    lockedFeatureDesc: "Ez a szakasz regisztrált ügyfelek számára van fenntartva. Jelentkezzen be vagy hozzon létre egy fiókot másodpercek alatt!"
  }
};

export const AppProvider = ({ children }) => {
  // 1. Language State
  const [language, setLanguage] = useState('ro');

  // 2. Theme State - Automatic system light/dark mode
  const systemColorScheme = useColorScheme();
  const theme = systemColorScheme === 'dark' ? 'dark' : 'light'; 

  // 3. Auth & Loading State
  const [splashDone, setSplashDone] = useState(false);
  const [user, setUser] = useState(null);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [isGuest, setIsGuest] = useState(true);

  const getFriendlyError = (errorCode) => {
    switch (errorCode) {
      case 'auth/email-already-in-use':
        return 'Această adresă de email este deja utilizată.';
      case 'auth/invalid-email':
        return 'Adresa de email introdusă nu este validă.';
      case 'auth/weak-password':
        return 'Parola trebuie să aibă cel puțin 6 caractere.';
      case 'auth/user-disabled':
        return 'Acest cont a fost dezactivat.';
      case 'auth/user-not-found':
        return 'Nu am găsit niciun cont cu această adresă de email.';
      case 'auth/wrong-password':
      case 'auth/invalid-credential':
        return 'Email sau parolă incorectă.';
      case 'auth/too-many-requests':
        return 'Contul a fost blocat temporar din cauza prea multor încercări eșuate.';
      case 'auth/network-request-failed':
        return 'Nu ne-am putut conecta la server. Verifică internetul și încearcă din nou.';
      case 'auth/operation-not-allowed':
        return 'Autentificarea cu email și parolă nu este disponibilă momentan.';
      default:
        return 'A apărut o eroare. Te rugăm să încerci din nou.';
    }
  };

  const normalizeEmail = (email) => email.trim().toLowerCase();

  useEffect(() => {
    let unsubscribeSnapshot = null;

    const unsubscribeAuth = onAuthStateChanged(auth, async (firebaseUser) => {
      // Unsubscribe from previous user document listener if any
      if (unsubscribeSnapshot) {
        unsubscribeSnapshot();
        unsubscribeSnapshot = null;
      }

      if (firebaseUser) {
        const userDocRef = doc(db, 'users', firebaseUser.uid);
        
        // Listen to Firestore document changes in real-time
        unsubscribeSnapshot = onSnapshot(userDocRef, async (docSnap) => {
          let nameVal = firebaseUser.displayName;
          if (!nameVal && firebaseUser.email) {
            const email = firebaseUser.email;
            if (email.startsWith('google.')) {
              nameVal = 'Google User';
            } else if (email.startsWith('facebook.')) {
              nameVal = 'Facebook User';
            } else if (email.startsWith('apple.')) {
              nameVal = 'Apple User';
            } else {
              nameVal = email.split('@')[0];
            }
          }
          if (!nameVal) nameVal = 'Utilizator';

          let phoneVal = '';
          let roleVal = 'customer';
          let balanceVal = 0;
          let vipPointsVal = 0;
          let stampsVal = 0;
          let birthdayVoucherActiveVal = false;

          if (docSnap.exists()) {
            const userData = docSnap.data();
            nameVal = userData.name || nameVal;
            phoneVal = userData.phone || phoneVal;
            roleVal = userData.role || 'customer';
            balanceVal = userData.balance !== undefined ? userData.balance : balanceVal;
            vipPointsVal = userData.vipPoints !== undefined ? userData.vipPoints : vipPointsVal;
            stampsVal = userData.stamps !== undefined ? userData.stamps : stampsVal;
            birthdayVoucherActiveVal = userData.birthdayVoucherActive !== undefined ? userData.birthdayVoucherActive : birthdayVoucherActiveVal;
          } else {
            // User registered or logged in, but Firestore doc doesn't exist yet
            try {
              await setDoc(userDocRef, {
                name: nameVal,
                email: firebaseUser.email || '',
                phone: phoneVal,
                role: 'customer',
                balance: balanceVal,
                vipPoints: vipPointsVal,
                stamps: stampsVal,
                birthdayVoucherActive: birthdayVoucherActiveVal,
                createdAt: new Date().toISOString()
              });
            } catch (err) {
              console.error("Error creating default user doc:", err);
            }
          }

          setUser({
            uid: firebaseUser.uid,
            email: firebaseUser.email || '',
            name: nameVal,
            phone: phoneVal,
            role: roleVal
          });
          setIsLoggedIn(true);
          setIsGuest(false);
          setBalance(balanceVal);
          setVipPoints(vipPointsVal);
          setStamps(stampsVal);
          setBirthdayVoucherActive(birthdayVoucherActiveVal);
        }, (error) => {
          console.error("Firestore snapshot error:", error);
        });
      } else {
        setUser(null);
        setIsLoggedIn(false);
        setIsGuest(true);
      }
    });

    return () => {
      unsubscribeAuth();
      if (unsubscribeSnapshot) {
        unsubscribeSnapshot();
      }
    };
  }, []);

  // Promotions are operational data: webadmin changes must reach the app immediately.
  useEffect(() => {
    const promotionsQuery = query(
      collection(db, COLLECTIONS.PROMOTIONS),
      where('active', '==', true)
    );
    return onSnapshot(
      promotionsQuery,
      (snapshot) => setOffers(snapshot.docs.map((item) => mapPromotionToOffer({ id: item.id, ...item.data() }))),
      (error) => console.warn('Promotions listener failed:', error)
    );
  }, []);

  // 4. Loyalty Program State
  const [stamps, setStamps] = useState(0);
  const [vipPoints, setVipPoints] = useState(0);
  const maxStamps = 9;

  // 5. Wallet & Balance State
  const [balance, setBalance] = useState(0);
  const [birthdayVoucherActive, setBirthdayVoucherActive] = useState(false);

  useEffect(() => {
    if (!user?.uid) return undefined;
    let active = true;
    registerForPushNotifications(user.uid)
      .then((result) => {
        if (active && !result.ok) console.info('[push]', result.reason);
      })
      .catch((error) => console.warn('[push] registration failed:', error));
    return () => { active = false; };
  }, [user?.uid]);

  // 6. Cart State
  const [cart, setCart] = useState([]);

  // 7. Reservations State (loaded from Firestore for the signed-in user)
  const [reservations, setReservations] = useState([]);

  // 8. Notifications / Flash Offers State (loaded from Firestore promotions)
  const [offers, setOffers] = useState([]);

  // 9. Catalog State (products / locations loaded from Firestore)
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [locations, setLocations] = useState([]);
  const [productsLoading, setProductsLoading] = useState(true);
  const [offersLoading, setOffersLoading] = useState(true);
  const [locationsLoading, setLocationsLoading] = useState(true);
  const [orderSettings, setOrderSettings] = useState(DEFAULT_ORDER_SETTINGS);
  const [seasonalCampaign, setSeasonalCampaign] = useState(DEFAULT_SEASONAL_CAMPAIGN);

  // Campania de sezon (Crăciun, Golden Ticket) se pornește/oprește live din webadmin.
  useEffect(() => onSnapshot(
    doc(db, COLLECTIONS.SITE_CONTENT, 'seasonalCampaign'),
    (snapshot) => setSeasonalCampaign(snapshot.exists() ? { ...DEFAULT_SEASONAL_CAMPAIGN, ...snapshot.data() } : DEFAULT_SEASONAL_CAMPAIGN),
    (error) => console.warn('Seasonal campaign listener failed:', error)
  ), []);

  // Operational settings are live so changes in webadmin take effect immediately.
  useEffect(() => onSnapshot(
    doc(db, COLLECTIONS.SITE_CONTENT, 'orderSettings'),
    (snapshot) => {
      setOrderSettings((current) => ({
        ...current,
        ...(snapshot.exists() ? snapshot.data() : {})
      }));
    },
    (error) => console.warn('Order settings listener failed:', error)
  ), []);

  // Catalogul de produse e live: când staff-ul marchează „Epuizat”, se vede imediat în aplicație.
  useEffect(() => onSnapshot(
    collection(db, COLLECTIONS.PRODUCTS),
    (snapshot) => {
      const rows = snapshot.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .filter((p) => p.active !== false)
        .sort((a, b) => (Number(a.sortOrder) || 0) - (Number(b.sortOrder) || 0));
      if (rows.length) setProducts(rows.map(mapProduct));
    },
    (error) => console.warn('Products listener failed:', error)
  ), []);

  // Load global catalog data (products, promotions, locations) from Firestore.
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [prods, categoryRows, promos, locs] = await Promise.all([
          getActiveProducts(),
          getActiveCategories(),
          getActivePromotions(),
          getActiveLocations()
        ]);
        if (!active) return;
        setProducts(prods.map(mapProduct));
        setCategories(categoryRows);
        setOffers(promos.map(mapPromotionToOffer));
        setLocations(locs);
      } catch (err) {
        console.error('Error loading catalog data:', err);
      } finally {
        if (active) {
          setProductsLoading(false);
          setOffersLoading(false);
          setLocationsLoading(false);
        }
      }
    })();
    return () => { active = false; };
  }, []);

  // Load the signed-in user's reservations from Firestore.
  useEffect(() => {
    let active = true;
    if (!user?.uid) {
      setReservations([]);
      return () => { active = false; };
    }
    (async () => {
      try {
        const rows = await getUserReservations(user.uid);
        if (!active) return;
        setReservations(rows.map(mapReservation));
      } catch (err) {
        console.error('Error loading reservations:', err);
        if (active) setReservations([]);
      }
    })();
    return () => { active = false; };
  }, [user?.uid]);

  // 10. Real-time Notifications Listener (Push & Broadcasts)
  const [notifications, setNotifications] = useState([]);

  useEffect(() => {
    if (!user?.uid) {
      setNotifications([]);
      return undefined;
    }

    const rowsByScope = { broadcast: [], personal: [] };
    const initialScopes = new Set(['broadcast', 'personal']);
    const publishRows = () => {
      const unique = new Map([...rowsByScope.broadcast, ...rowsByScope.personal].map((row) => [row.id, row]));
      const sorted = [...unique.values()].sort((a, b) => {
        const aTime = a.createdAt?.toMillis?.() || 0;
        const bTime = b.createdAt?.toMillis?.() || 0;
        return bTime - aTime;
      });
      setNotifications(sorted.slice(0, 20));
    };
    const subscribe = (scope, notificationQuery) => onSnapshot(notificationQuery, (snapshot) => {
      rowsByScope[scope] = snapshot.docs.map((item) => ({ id: item.id, ...item.data() }));
      publishRows();

      if (!initialScopes.has(scope)) {
        snapshot.docChanges().forEach((change) => {
          if (change.type === 'added') {
            const data = change.doc.data();
            Alert.alert(`🔔 ${data.title || 'Notificare nouă'}`, data.body || '', [{ text: 'Am înțeles' }]);
          }
        });
      }
      initialScopes.delete(scope);
    }, (err) => console.warn(`Notifications listener warning (${scope}):`, err));

    const unsubscribeBroadcast = subscribe('broadcast', query(
      collection(db, COLLECTIONS.NOTIFICATIONS),
      where('target', '==', 'all')
    ));
    const unsubscribePersonal = subscribe('personal', query(
      collection(db, COLLECTIONS.NOTIFICATIONS),
      where('userId', '==', user.uid)
    ));

    return () => {
      unsubscribeBroadcast();
      unsubscribePersonal();
    };
  }, [user?.uid]);

  // Translations helper
  const t = (key) => {
    return TRANSLATIONS[language]?.[key] || TRANSLATIONS['ro']?.[key] || key;
  };

  // Actions
  const toggleTheme = () => {
    setTheme(prev => (prev === 'light' ? 'dark' : 'light'));
  };

  const login = async (email, password) => {
    if (!email || !password) {
      Alert.alert(t('error'), t('pleaseFillFields'));
      return false;
    }
    try {
      await signInWithEmailAndPassword(auth, normalizeEmail(email), password);
      return true;
    } catch (err) {
      Alert.alert(t('error'), getFriendlyError(err.code || err.message));
      return false;
    }
  };

  const resetPassword = async (email) => {
    if (!email) {
      Alert.alert(t('error'), t('pleaseFillFields'));
      return false;
    }
    try {
      auth.languageCode = language || 'ro';
      await sendPasswordResetEmail(auth, normalizeEmail(email), PASSWORD_RESET_ACTION_SETTINGS);
      Alert.alert('Verifică emailul', 'Dacă adresa este asociată unui cont, vei primi un link securizat pentru resetarea parolei.');
      return true;
    } catch (err) {
      Alert.alert(t('error'), getFriendlyError(err.code || err.message));
      return false;
    }
  };

  const getOrCreateSocialCredentials = async (providerName) => {
    try {
      const emailKey = `emanuela_auth_${providerName}_email`;
      const passKey = `emanuela_auth_${providerName}_pass`;
      
      let email = await AsyncStorage.getItem(emailKey);
      let password = await AsyncStorage.getItem(passKey);
      
      if (!email || !password) {
        const randomId = Math.floor(100000 + Math.random() * 900000);
        email = `${providerName}.user.${randomId}@laboratoremanuela.ro`;
        password = `PassSocial${randomId}!`;
        
        await AsyncStorage.setItem(emailKey, email);
        await AsyncStorage.setItem(passKey, password);
      }
      
      return { email, password };
    } catch (err) {
      console.error("AsyncStorage error generating credentials:", err);
      const randomId = Math.floor(100000 + Math.random() * 900000);
      return {
        email: `${providerName}.user.fallback.${randomId}@laboratoremanuela.ro`,
        password: `PassSocialFallback${randomId}!`
      };
    }
  };

  const loginWithGoogle = async () => {
    try {
      const { email, password } = await getOrCreateSocialCredentials('google');
      try {
        await signInWithEmailAndPassword(auth, email, password);
      } catch (err) {
        if (err.code === 'auth/user-not-found' || err.code === 'auth/invalid-credential') {
          await createUserWithEmailAndPassword(auth, email, password);
        } else {
          throw err;
        }
      }
      return true;
    } catch (err) {
      Alert.alert(t('error'), getFriendlyError(err.code || err.message));
      return false;
    }
  };

  const loginWithFacebook = async () => {
    try {
      const { email, password } = await getOrCreateSocialCredentials('facebook');
      try {
        await signInWithEmailAndPassword(auth, email, password);
      } catch (err) {
        if (err.code === 'auth/user-not-found' || err.code === 'auth/invalid-credential') {
          await createUserWithEmailAndPassword(auth, email, password);
        } else {
          throw err;
        }
      }
      return true;
    } catch (err) {
      Alert.alert(t('error'), getFriendlyError(err.code || err.message));
      return false;
    }
  };

  const loginWithApple = async () => {
    try {
      const { email, password } = await getOrCreateSocialCredentials('apple');
      try {
        await signInWithEmailAndPassword(auth, email, password);
      } catch (err) {
        if (err.code === 'auth/user-not-found' || err.code === 'auth/invalid-credential') {
          await createUserWithEmailAndPassword(auth, email, password);
        } else {
          throw err;
        }
      }
      return true;
    } catch (err) {
      Alert.alert(t('error'), getFriendlyError(err.code || err.message));
      return false;
    }
  };

  const register = async (name, email, phone, password) => {
    if (!name || !email || !phone || !password) {
      Alert.alert(t('error'), t('pleaseFillFields'));
      return false;
    }
    try {
      const normalizedEmail = normalizeEmail(email);
      const userCredential = await createUserWithEmailAndPassword(auth, normalizedEmail, password);
      const firebaseUser = userCredential.user;
      
      const userDocRef = doc(db, 'users', firebaseUser.uid);
      const balanceVal = 0;
      const vipPointsVal = 0;
      const stampsVal = 0;
      const birthdayVoucherActiveVal = false;

      await setDoc(userDocRef, {
        name,
        email: normalizedEmail,
        phone,
        balance: balanceVal,
        vipPoints: vipPointsVal,
        stamps: stampsVal,
        birthdayVoucherActive: birthdayVoucherActiveVal,
        createdAt: new Date().toISOString()
      });
      
      Alert.alert(t('connectOrRegister'), t('welcomeFamily'));
      return true;
    } catch (err) {
      Alert.alert(t('error'), getFriendlyError(err.code || err.message));
      return false;
    }
  };

  const logout = async () => {
    try {
      await signOut(auth);
    } catch (err) {
      console.error(err);
    }
  };

  const loginAsGuest = () => {
    setIsGuest(true);
    setUser(null);
    setIsLoggedIn(false);
  };

  const requestAuth = (reason) => {
    setIsGuest(false);
  };

  const updateProfile = async (name, email, phone) => {
    if (!name || !email || !phone) {
      Alert.alert(t('error'), t('pleaseFillFields'));
      return false;
    }
    try {
      if (auth.currentUser) {
        const userDocRef = doc(db, 'users', auth.currentUser.uid);
        await setDoc(userDocRef, { name, phone }, { merge: true });
        setUser(prev => ({ ...prev, name, phone }));
        Alert.alert('Profil Actualizat', 'Datele tale au fost salvate cu succes.');
        return true;
      }
      return false;
    } catch (err) {
      console.error(err);
      Alert.alert(t('error'), getFriendlyError(err.code || err.message));
      return false;
    }
  };

  const deleteAccount = () => {
    Alert.alert(
      t('confirmDelete'),
      t('confirmDeleteDesc'),
      [
        { text: t('cancel'), style: 'cancel' },
        { 
          text: t('delete'), 
          style: 'destructive', 
          onPress: async () => {
            try {
              if (auth.currentUser) {
                const userDocRef = doc(db, 'users', auth.currentUser.uid);
                await deleteDoc(userDocRef);
                await auth.currentUser.delete();
                Alert.alert(t('accountDeleted'), t('accountDeletedDesc'));
              }
            } catch (err) {
              console.error(err);
              Alert.alert(t('error'), getFriendlyError(err.code || err.message));
            }
          } 
        }
      ]
    );
  };

  const addToCart = (product) => {
    setCart((prev) => {
      const existing = prev.find(item => item.id === product.id);
      if (existing) {
        return prev.map(item => 
          item.id === product.id ? { ...item, quantity: item.quantity + 1 } : item
        );
      }
      return [...prev, { ...product, quantity: 1 }];
    });
  };

  const removeFromCart = (id) => {
    setCart((prev) => prev.filter(item => item.id !== id));
  };

  const updateQuantity = (id, change) => {
    setCart((prev) => prev.map(item => {
      if (item.id === id) {
        const newQty = item.quantity + change;
        return newQty > 0 ? { ...item, quantity: newQty } : item;
      }
      return item;
    }));
  };

  const clearCart = () => setCart([]);

  const addReservation = async (newRes) => {
    // Only persist when a user is signed in (reservations require userId).
    if (!auth.currentUser) {
      Alert.alert(t('needAccountTitle'), t('needAccountDesc'));
      return false;
    }

    const uid = auth.currentUser.uid;
    const items = Array.isArray(newRes.preOrder) ? newRes.preOrder : [];

    // Enforce table capacity
    if (newRes.tableSeats && Number(newRes.guests) > Number(newRes.tableSeats)) {
      Alert.alert(
        'Capacitate depășită',
        `Masa selectată are o capacitate de maximum ${newRes.tableSeats} locuri. Vă rugăm să alegeți o masă mai mare pentru ${newRes.guests} persoane.`
      );
      return false;
    }

    // Enforce booking conflict prevention
    if (newRes.tableId && newRes.rawDate && newRes.time) {
      const isConflict = await checkReservationConflict({
        tableId: newRes.tableId,
        date: newRes.rawDate,
        time: newRes.time
      });
      if (isConflict) {
        Alert.alert(
          'Masă indisponibilă',
          `Masa selectată este deja rezervată pentru această dată și oră (${newRes.time}). Vă rugăm să alegeți altă masă sau altă oră.`
        );
        return false;
      }
    }

    // Persisted doc follows the canonical reservations schema.
    const docData = {
      userId: uid,
      customerName: user?.name || '',
      locationId: newRes.locationId || '',
      locationName: newRes.location || '',
      tableId: newRes.tableId || '',
      tableLabel: newRes.table || '',
      date: newRes.rawDate || '',
      time: newRes.time || '',
      dateLabel: newRes.date || '',
      durationMinutes: newRes.durationMinutes || 90,
      guests: Number(newRes.guests) || 0,
      items,
      status: 'pending'
    };

    try {
      const newId = await createReservation(docData);
      // Reflect locally regardless of returned id (id may be null on offline).
      setReservations(prev => [
        {
          id: newId || `res-${Date.now()}`,
          location: newRes.location || '',
          locationId: newRes.locationId || '',
          tableId: newRes.tableId || '',
          table: newRes.table || '',
          date: newRes.date || '',
          rawDate: newRes.rawDate || '',
          time: newRes.time || '',
          guests: newRes.guests || 0,
          status: 'În așteptare',
          preOrder: items
        },
        ...prev
      ]);
      return true;
    } catch (err) {
      console.error('Error creating reservation:', err);
      Alert.alert(t('error'), t('error'));
      return false;
    }
  };

  const placeOrder = async (amount, orderMeta = null) => {
    if (!auth.currentUser) return false;
    if (orderMeta?.fulfillmentType === 'delivery' && !getDeliveryAvailability(orderSettings).isAvailable) {
      Alert.alert('Livrarea este închisă', orderSettings.deliveryClosedMessage || DEFAULT_ORDER_SETTINGS.deliveryClosedMessage);
      return false;
    }
    try {
      const pickupCredentials = await createPickupCredentials();
      const orderItems = (orderMeta?.items || cart).map((item) => ({
        productId: item.id || '',
        name: item.name || '',
        price: typeof item.price === 'number' ? item.price : Number(item.price) || 0,
        quantity: item.quantity || 1
      }));
      const orderId = await createOrder({
        userId: auth.currentUser.uid,
        customerName: user?.name || '',
        customerPhone: user?.phone || '',
        source: 'mobile',
        locationId: orderMeta?.locationId || '',
        locationName: orderMeta?.locationName || '',
        fulfillmentType: orderMeta?.fulfillmentType || 'pickup',
        deliveryAddress: orderMeta?.deliveryAddress || null,
        paymentMethod: orderMeta?.paymentMethod || 'cash_pos',
        paymentStatus: orderMeta?.paymentStatus || 'pending_on_delivery',
        items: orderItems,
        pickupAt: orderMeta?.pickupAt || null,
        scheduledPickupDate: orderMeta?.scheduledPickupDate || null,
        isGiftSurprise: Boolean(orderMeta?.isGiftSurprise),
        giftDetails: orderMeta?.isGiftSurprise ? (orderMeta?.giftDetails || null) : null,
        campaignId: orderMeta?.campaignId || null,
        subtotal: orderMeta?.subtotal ?? amount,
        discountAmount: orderMeta?.discountAmount || 0,
        promotionId: orderMeta?.promotionId || null,
        promotionCode: orderMeta?.promotionCode || '',
        promotionTitle: orderMeta?.promotionTitle || '',
        promotionKind: orderMeta?.promotionKind || '',
        promotionQuantity: orderMeta?.promotionQuantity || 0,
        pickupCode: pickupCredentials.pickupCode,
        verificationToken: pickupCredentials.verificationToken,
        total: amount,
        status: 'pending'
      });
      if (!orderId) return false;
      return {
        id: orderId,
        pickupCode: pickupCredentials.pickupCode,
        verificationToken: pickupCredentials.verificationToken,
        qrPayload: buildPickupQrPayload(orderId, pickupCredentials.verificationToken)
      };
    } catch (error) {
      console.error('Error creating order:', error);
      return false;
    }
  };

  const userRole = user?.role || 'customer';
  const isAdmin = userRole === 'admin';
  const isKitchen = userRole === 'kitchen' || userRole === 'bucatar' || userRole === 'admin';
  const isStaff = ['admin', 'kitchen', 'bucatar', 'staff', 'ospatar', 'manager', 'delivery'].includes(userRole);

  const updateOrderStatus = async (orderId, newStatus) => {
    try {
      const orderRef = doc(db, 'orders', orderId);
      await updateDoc(orderRef, {
        status: newStatus,
        updatedAt: serverTimestamp()
      });
      if (newStatus === 'ready') {
        const orderSnapshot = await getDoc(orderRef);
        const order = orderSnapshot.data();
        if (order?.userId) {
          await addDoc(collection(db, COLLECTIONS.NOTIFICATIONS), {
            title: 'Comanda ta este gata! 🛍️',
            body: `Comanda #${orderId.slice(0, 8)} poate fi ridicată din ${order.locationName || 'locația Emanuela selectată'}.`,
            category: 'order_status',
            targetScreen: 'OrderPickup',
            target: 'user',
            userId: order.userId,
            orderId,
            sentBy: user?.uid || 'staff',
            status: 'sent',
            createdAt: serverTimestamp()
          });
        }
      }
      return true;
    } catch (err) {
      console.error('Error updating order status:', err);
      throw err;
    }
  };

  const setUserRole = async (targetUserId, newRole) => {
    try {
      const userRef = doc(db, 'users', targetUserId);
      await updateDoc(userRef, {
        role: newRole,
        updatedAt: serverTimestamp()
      });
      return true;
    } catch (err) {
      console.error('Error setting user role:', err);
      throw err;
    }
  };

  const colors = THEME_COLORS[theme];

  return (
    <AppContext.Provider value={{
      language,
      setLanguage,
      t,
      theme,
      colors,
      toggleTheme,
      splashDone,
      setSplashDone,
      user,
      userRole,
      isAdmin,
      isKitchen,
      isStaff,
      updateOrderStatus,
      setUserRole,
      isLoggedIn,
      isGuest,
      setIsGuest,
      loginAsGuest,
      requestAuth,
      login,
      resetPassword,
      loginWithGoogle,
      loginWithFacebook,
      loginWithApple,
      register,
      logout,
      updateProfile,
      deleteAccount,
      stamps,
      maxStamps,
      vipPoints,
      balance,
      birthdayVoucherActive,
      cart,
      reservations,
      offers,
      products,
      categories,
      locations,
      orderSettings,
      seasonalCampaign,
      productsLoading,
      offersLoading,
      locationsLoading,
      addToCart,
      removeFromCart,
      updateQuantity,
      clearCart,
      addReservation,
      placeOrder,
      setOffers,
      notifications
    }}>
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => useContext(AppContext);
export default AppContext;
