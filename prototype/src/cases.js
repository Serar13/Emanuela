// Rolurile și cazurile prototipului Emanuela. Fiecare pas are un titlu și o
// propoziție pentru cine privește, plus ce face „degetul” pe telefonul real.
// `ready` e textul care trebuie să apară ca aplicația să fie pornită.
// Staff-ul, bucătarul, curierul și adminul intră direct în panoul operațional.

import { Cancelled } from './driver.js';

const READY = {
  client: 'Catalog Meniu',
  guest: 'Catalog Meniu',
  kitchen: '👩‍🍳 Bucătar / Laborator',
  staff: '🍽️ Staff Sală / Ospătar',
  delivery: '🛵 Curier Livrări',
  admin: '👑 Administrator',
};

/** Deschide coșul; dacă prima atingere a venit în timpul animației, mai apasă o dată. */
const openCart = async (d) => {
  await d.tap('Coșul Tău');
  try {
    await d.expect('Modalitate Comandă:', { timeout: 2500 });
  } catch (e) {
    if (e instanceof Cancelled) throw e;
    await d.tap('Coșul Tău');
    await d.expect('Modalitate Comandă:');
  }
};

const sendOrder = async (d) => {
  await d.tap('La preluare / livrare');
  await d.tap('Trimite Comanda', { settle: 1400 });
  await d.expect('Arată codul la ridicare');
};

export const roles = [
  {
    id: 'craciun', title: 'Crăciun 2026 🎄', season: true, phone: 'client', icon: 'gift', emoji: '🎄',
    who: 'Oferta de Crăciun, Golden Ticket și Candy Bar, văzute de client, staff și admin.',
  },
  {
    id: 'paste', title: 'Paște 2027 🐣', season: true, phone: 'client', icon: 'gift', emoji: '🐣',
    who: 'Campania de Paște pornită din webadmin: ecran de pornire cu ouă, Happy Hour și comenzi cu zi de ridicare. Produse și prețuri demonstrative.',
  },
  { id: 'client', title: 'Client', who: 'Are cont: comandă, ridică pe cod, strânge ștampile și folosește oferte.', icon: 'user' },
  { id: 'guest', title: 'Vizitator fără cont', who: 'Răsfoiește catalogul; contul i se cere abia la comandă.', icon: 'eye' },
  { id: 'kitchen', title: 'Bucătar (KDS)', who: 'Vede comenzile noi și le duce din „în așteptare” în „gata”.', icon: 'chef' },
  { id: 'staff', title: 'Staff vitrină', who: 'Verifică codul clientului și predă comanda.', icon: 'store' },
  { id: 'delivery', title: 'Curier', who: 'Vede ce e gata de livrat, adresa, și închide livrarea.', icon: 'bike' },
  { id: 'admin', title: 'Administrator', who: 'Vede tot fluxul și poate lucra în locul oricărui rol.', icon: 'crown' },
];

export const cases = [
  // ------------------------------------------------------------ Paște 2027
  {
    id: 'paste-pornire',
    role: 'paste',
    title: 'Aplicația se îmbracă de Paște',
    who: 'Adminul a pornit campania: ecranul de pornire cu ouă, apoi ouă care plutesc peste catalog.',
    icon: 'star',
    ready: '🐣 Paște fericit',
    steps: [
      {
        title: 'Ecranul de pornire',
        body: 'Ouă pictate și lalele, „Paște fericit”. Fără campanie, e ecranul obișnuit.',
        act: async (d) => {
          await d.expect('🐣 Paște fericit');
        },
        hold: 2600,
      },
      {
        title: 'Catalogul de Paște',
        body: 'Banner mov și ouă de Paște care plutesc peste aplicație.',
        act: async (d) => {
          await d.expect('Oferta de Paște');
        },
        hold: 3000,
      },
      {
        title: 'Produsele campaniei',
        body: 'Bannerul duce direct în categoria „Paște”.',
        act: async (d) => {
          await d.tap('Oferta de Paște');
          await d.expect('Cozonac cu nucă');
        },
      },
    ],
  },
  {
    id: 'paste-happy',
    role: 'paste',
    title: 'Happy Hour de Paște',
    who: 'Marți, 16:00: reducerea automată de -15% la produsele campaniei.',
    icon: 'tag',
    steps: [
      {
        title: 'Reducerea apare singură',
        body: 'La 16:00, în zilele lucrătoare, produsele de Paște au eticheta HAPPY HOUR.',
        act: async (d) => {
          await d.tap('Oferta de Paște');
          await d.expect('HAPPY HOUR');
        },
        hold: 2800,
      },
      {
        title: 'Pască și cozonac',
        body: 'Le pune în coș; reducerea se aplică fără cod.',
        act: async (d) => {
          await d.tapNear('Pască cu brânză dulce');
          await d.tapNear('Cozonac cu nucă');
          await openCart(d);
          await d.expect('⚡ Happy Hour Paște aplicat automat', { prefix: true });
        },
        hold: 2800,
      },
      {
        title: 'Zi și locație',
        body: 'Ridicare joi, 29 aprilie, din Cartierul Tudor.',
        act: async (d) => {
          await d.tap('Ridicare din locație');
          await d.tap('Cartierul Tudor');
          await d.tap('Joi, 29 aprilie');
        },
      },
      {
        title: 'Trimite comanda',
        body: 'Primește codul de ridicare.',
        act: sendOrder,
        hold: 3000,
      },
    ],
  },
  {
    id: 'paste-comanda',
    role: 'paste',
    clock: '2027-04-22T10:00',
    title: 'Comandă de Paște cu cod',
    who: 'Joi dimineața, în afara Happy Hour: codul PASTE10 (-10% la minim 100 lei).',
    icon: 'bag',
    steps: [
      {
        title: 'Alege produsele',
        body: 'Pască și cozonac, din categoria Paște.',
        act: async (d) => {
          await d.tap('Oferta de Paște');
          await d.tapNear('Pască cu brânză dulce');
          await d.tapNear('Cozonac cu nucă');
          await openCart(d);
        },
      },
      {
        title: 'Codul de reducere',
        body: 'PASTE10 la „Cod de reducere”.',
        act: async (d) => {
          await d.type('EMANUELA20', 'PASTE10');
          await d.tap('Aplică');
          await d.expect('Cod aplicat: -10.50 RON');
        },
        hold: 2600,
      },
      {
        title: 'Ridicare în ziua de Paște',
        body: 'Vineri, 30 aprilie, din Cartierul Unirii.',
        act: async (d) => {
          await d.tap('Ridicare din locație');
          await d.tap('Cartierul Unirii');
          await d.tap('Vineri, 30 aprilie');
        },
      },
      {
        title: 'Trimite comanda',
        body: 'Confirmarea arată ziua ridicării.',
        act: async (d) => {
          await sendOrder(d);
          await d.expect('Vineri, 30 aprilie');
        },
        hold: 3000,
      },
    ],
  },
  {
    id: 'paste-inchis',
    role: 'paste',
    clock: '2027-04-30T10:00',
    title: 'După încheierea comenzilor',
    who: 'Telefonul e pe 30 aprilie: comenzile de Paște s-au încheiat pe 28.',
    icon: 'lock',
    steps: [
      {
        title: 'Un tort de Paște',
        body: 'Produsul se vede în catalog.',
        act: async (d) => {
          await d.tap('Oferta de Paște');
          await d.tapNear('Tort cu lalele');
          await openCart(d);
        },
      },
      {
        title: 'Aplicația spune clar de ce nu',
        body: 'Mesaj cu data limită și trimitere la vitrine.',
        act: async (d) => {
          await d.tap('La preluare / livrare');
          await d.tap('Trimite Comanda', { settle: 1000 });
          await d.expect('Comenzile de Paște s-au încheiat');
        },
        hold: 3400,
      },
    ],
  },

  // ------------------------------------------------------------ Crăciun 2026
  {
    id: 'craciun-comanda',
    role: 'craciun',
    as: 'client',
    title: 'Comandă de Crăciun cu ridicare pe 23',
    who: 'Client: cutia asortată Premium (poate ascunde un Golden Ticket) și o Marlenka.',
    icon: 'gift',
    steps: [
      {
        title: 'Vede oferta de Crăciun',
        body: 'Bannerul din catalog: comenzi până pe 18 decembrie, ridicare 22–24.',
        act: async (d) => {
          await d.tap('Oferta de Crăciun');
          await d.expect('Pachet Clasic de Crăciun');
        },
      },
      {
        title: 'Cutia cu Golden Ticket',
        body: 'Eticheta ✨ Golden Ticket pe cutiile Premium și Deluxe. Propunere: comenzile din aplicație participă doar după un act adițional la regulament.',
        act: async (d) => {
          await d.scrollTo('Cutie asortată Premium (1 kg)');
          await d.expect('✨ Golden Ticket');
          await d.tapNear('Cutie asortată Premium (1 kg)');
          await d.tapNear('Marlenka (500 g)');
        },
      },
      {
        title: 'Alege ziua ridicării',
        body: 'La coș, în locul „în 60 de minute”, apar doar zilele de Crăciun.',
        act: async (d) => {
          await openCart(d);
          await d.tap('Ridicare din locație');
          await d.tap('Cartierul Unirii');
          await d.expect('Ziua ridicării (comandă de Crăciun):');
          await d.tap('Miercuri, 23 decembrie');
        },
        hold: 2600,
      },
      {
        title: 'Primește codul',
        body: 'Confirmarea arată ziua ridicării și codul de 6 cifre.',
        act: async (d) => {
          await sendOrder(d);
          await d.expect('Miercuri, 23 decembrie');
        },
        hold: 3200,
      },
    ],
  },
  {
    id: 'craciun-cluj',
    role: 'craciun',
    as: 'client',
    title: 'Ridicare din Cluj-Napoca',
    who: 'Client din Cluj: Emanuela Experience Mărăști, a cincea locație.',
    icon: 'store',
    steps: [
      {
        title: 'Pachetul Premium de Crăciun',
        body: 'Din categoria „Crăciun”.',
        act: async (d) => {
          await d.tap('Crăciun');
          await d.tapNear('Pachet Premium Crăciun');
          await openCart(d);
        },
      },
      {
        title: 'Locația din Cluj',
        body: 'Cluj-Napoca (Mărăști), ridicare marți, 22 decembrie.',
        act: async (d) => {
          await d.tap('Ridicare din locație');
          await d.tap('Cluj-Napoca (Mărăști)');
          await d.tap('Marți, 22 decembrie');
        },
      },
      {
        title: 'Trimite comanda',
        body: 'Codul de ridicare merge în oricare locație.',
        act: async (d) => {
          await sendOrder(d);
          await d.expect('Emanuela Experience - Cluj-Napoca (Mărăști)');
        },
        hold: 3000,
      },
    ],
  },
  {
    id: 'craciun-bucatarie',
    role: 'craciun',
    as: 'client',
    keepWorld: true,
    title: 'Livrare de Crăciun: bucătăria vede ziua',
    who: 'Tort livrat în Târgu Mureș pe 24 decembrie, apoi panoul bucătăriei.',
    icon: 'chef',
    steps: [
      {
        title: 'Clientul comandă cu livrare',
        body: 'Tort mousse pere, caramel și scorțișoară; livrare joi, 24 decembrie.',
        act: async (d) => {
          await d.tap('Crăciun');
          await d.tapNear('Tort mousse pere, caramel și scorțișoară (1,5 kg)');
          await openCart(d);
          await d.tap('Livrare la domiciliu');
          await d.expect('Ziua livrării (comandă de Crăciun):');
          await d.tap('Joi, 24 decembrie');
          await d.type('Strada, Număr', 'Str. Bolyai 3, ap. 2');
          await d.tap('La preluare / livrare');
          await d.tap('Trimite Comanda', { settle: 1400 });
          await d.expect('COMANDĂ ÎNREGISTRATĂ');
        },
      },
      {
        title: 'Bucătarul o vede',
        body: 'Pe card: „Comandă programată · Joi, 24 decembrie”, plus adresa livrării.',
        act: async (d, run) => {
          await run.switchRole('kitchen', READY.kitchen);
          await d.expect('Ioana Pop');
          await d.expectWithin('Ioana Pop', 'Comandă programată · Joi, 24 decembrie');
        },
        hold: 3200,
      },
    ],
  },
  {
    id: 'craciun-inchis',
    role: 'craciun',
    as: 'client',
    clock: '2026-12-19T10:00',
    title: 'După 18 decembrie',
    who: 'Telefonul e pe 19 decembrie: comenzile de Crăciun s-au închis.',
    icon: 'lock',
    steps: [
      {
        title: 'Vrea o cutie Deluxe',
        body: 'Produsele se văd în catalog.',
        act: async (d) => {
          await d.tap('Crăciun');
          await d.tapNear('Cutie asortată Deluxe (1 kg)');
          await openCart(d);
        },
      },
      {
        title: 'Aplicația spune clar de ce nu',
        body: 'Comenzile cu ridicare 22–24 s-au încheiat pe 18; o trimite la vitrine.',
        act: async (d) => {
          await d.tap('La preluare / livrare');
          await d.tap('Trimite Comanda', { settle: 1000 });
          await d.expect('Comenzile de Crăciun s-au încheiat');
        },
        hold: 3400,
      },
    ],
  },
  {
    id: 'golden-client',
    role: 'craciun',
    as: 'client',
    title: 'Clientul găsește un Golden Ticket',
    who: 'Ce face cu tichetul: canalele oficiale din regulament.',
    icon: 'star',
    steps: [
      {
        title: 'Cardul Golden Ticket',
        body: 'În „Oferte Exclusive”: premiile și cum participă.',
        act: async (d) => {
          await d.tap('Oferte Exclusive', { index: -1 });
          await d.expect('Cutia ta poate ascunde un voucher');
        },
      },
      {
        title: 'A găsit tichetul',
        body: 'Postare cu #GoldenTicketEmanuela, WhatsApp, e-mail sau în locație.',
        act: async (d) => {
          await d.tap('Am găsit un tichet');
          await d.expect('Ai găsit un Golden Ticket? 🎉');
        },
        hold: 4200,
      },
      {
        title: 'Înțelege pașii',
        body: 'Premiul vine după validare și predarea tichetului original.',
        act: async (d) => {
          await d.tap('Am înțeles');
        },
      },
    ],
  },
  {
    id: 'golden-staff',
    role: 'craciun',
    as: 'staff',
    title: 'Staff-ul înregistrează un tichet',
    who: 'Clientul vine la vitrină cu tichetul GT-A · 7XK4-02.',
    icon: 'store',
    steps: [
      {
        title: 'Tabul Golden Ticket',
        body: 'Tab nou în bara de jos, doar cât e campania activă.',
        act: async (d) => {
          await d.tap('Ticket');
          await d.expect('CLIENT CU TICHET LA VITRINĂ');
        },
      },
      {
        title: 'Copiază seria și codul',
        body: 'Plus numele și telefonul. Fără CNP sau adresă în aplicație.',
        act: async (d) => {
          await d.type('Serie', 'GT-A');
          await d.type('Cod de pe tichet', '7XK4-02');
          await d.type('Numele clientului', 'Sorin Pop');
          await d.type('Telefon client', '0700 000 302');
        },
      },
      {
        title: 'Înregistrează',
        body: 'Clientul păstrează tichetul; adminul verifică procesul-verbal.',
        act: async (d) => {
          await d.tap('Înregistrează revendicarea', { index: -1, settle: 1000 });
          await d.expect('Revendicare înregistrată');
        },
        hold: 3400,
      },
      {
        title: 'Apare în listă',
        body: 'Status: de verificat de admin.',
        act: async (d) => {
          await d.tap('OK');
          await d.expectWithin('GT-A · 7XK4-02', 'De verificat de admin', { card: 'GT-A · 7XK4-02' });
        },
      },
    ],
  },
  {
    id: 'golden-admin',
    role: 'craciun',
    as: 'admin',
    title: 'Adminul validează un tichet',
    who: 'Mihaela a revendicat ieri tichetul GT-B · K7Q2-19.',
    icon: 'crown',
    steps: [
      {
        title: 'Revendicările',
        body: 'Tabul Golden Ticket din panoul adminului.',
        act: async (d) => {
          await d.tap('Ticket');
          await d.expect('GT-B · K7Q2-19');
        },
      },
      {
        title: 'Verifică procesul-verbal',
        body: 'Seria și codul trebuie să corespundă comenzii câștigătoare.',
        act: async (d) => {
          await d.tap('Validează');
          await d.expect('Validezi tichetul?');
        },
        hold: 3000,
      },
      {
        title: 'Validat',
        body: 'Urmează predarea tichetului original și procesul-verbal.',
        act: async (d) => {
          await d.tap('Da, validez', { settle: 1000 });
          await d.expect('Validată (conform PV)');
        },
        hold: 2800,
      },
    ],
  },
  {
    id: 'candy-bar',
    role: 'craciun',
    as: 'client',
    title: 'Cerere Candy Bar pentru nuntă',
    who: '100 de invitați, pachetul Premium, 150 g de persoană.',
    icon: 'calendar',
    steps: [
      {
        title: 'Evenimente',
        body: 'În „Oferte Exclusive”, filtrul Evenimente.',
        act: async (d) => {
          await d.tap('Oferte Exclusive', { index: -1 });
          await d.tap('Evenimente');
          await d.tap('Candy Bar pentru evenimentul tău');
          await d.expect('Cerere Candy Bar');
        },
      },
      {
        title: 'Pachetul și invitații',
        body: 'Prețurile publicate: Premium 27 lei/persoană la 150 g.',
        act: async (d) => {
          await d.tap('Nuntă');
          await d.tap('Premium');
          await d.tap('+10');
          await d.tap('+10');
          await d.expect('100 invitați');
        },
      },
      {
        title: 'Estimarea',
        body: 'Orientativă: oferta finală vine după degustarea gratuită.',
        act: async (d) => {
          await d.type('Ex: 14 iunie', '14 iunie 2027');
          await d.scrollTo('ESTIMARE ORIENTATIVĂ');
          await d.expect('2.700 lei');
        },
        hold: 2800,
      },
      {
        title: 'Trimite cererea',
        body: 'Ajunge în webadmin la „Cereri de ofertă”.',
        act: async (d) => {
          await d.tap('Trimite cererea', { settle: 1000 });
          await d.expect('Cererea a ajuns la echipa de evenimente 🎉');
        },
        hold: 3200,
      },
    ],
  },
  {
    id: 'corporate',
    role: 'craciun',
    as: 'client',
    title: 'Comandă cu cod de firmă',
    who: 'Angajat al unei firme partenere: -20% la minim 150 lei (cod de probă).',
    icon: 'tag',
    steps: [
      {
        title: 'Un tort pentru birou',
        body: 'Tort Red Velvet, 252 lei.',
        act: async (d) => {
          await d.tapNear('Tort Red Velvet');
          await openCart(d);
        },
      },
      {
        title: 'Codul firmei',
        body: 'PARTENER20 la „Cod de reducere”.',
        act: async (d) => {
          await d.type('EMANUELA20', 'PARTENER20');
          await d.tap('Aplică');
          await d.expect('Cod aplicat: -50.40 RON');
        },
        hold: 2600,
      },
      {
        title: 'Trimite comanda',
        body: 'Ridicare din Emanuela Experience; legitimația se arată la ridicare.',
        act: async (d) => {
          await d.tap('Ridicare din locație');
          await d.tap('Emanuela Experience');
          await sendOrder(d);
        },
        hold: 3000,
      },
    ],
  },

  // ------------------------------------------------------------ Client
  {
    id: 'ridicare',
    role: 'client',
    title: 'Comandă cu ridicare din laborator',
    who: 'Client cu cont: comandă, primește un cod, ridică fără coadă.',
    icon: 'bag',
    steps: [
      {
        title: 'Alege prăjiturile',
        body: 'Din catalog adaugă în coș o Mousse Baby Pink și Cake Pops.',
        act: async (d) => {
          await d.tapNear('Mousse Baby Pink');
          await d.tapNear('Cake Pops');
        },
      },
      {
        title: 'Laboratorul și ora',
        body: 'Ridicare de la Cartierul Tudor. Orele vin din programul locației: nu poți alege o oră când e închis.',
        act: async (d) => {
          await openCart(d);
          await d.tap('Ridicare din locație');
          await d.tap('Cartierul Tudor');
          await d.tap('Azi, 11:15');
        },
      },
      {
        title: 'Trimite comanda',
        body: 'Plătește la ridicare (numerar sau card la POS).',
        act: sendOrder,
      },
      {
        title: 'Primește codul de ridicare',
        body: 'QR și cod de 6 cifre: la vitrină îl arată și ia comanda.',
        act: async (d) => {
          await d.scrollTo('COD RIDICARE');
          await d.expect('Am salvat codul');
        },
        hold: 3200,
      },
      {
        title: 'Comanda rămâne la îndemână',
        body: 'Sus în catalog: statusul live și codul cu QR, oricând. Și în Profil → Comenzile mele.',
        act: async (d) => {
          await d.tap('Am salvat codul');
          await d.expect('Comanda ta în curs');
          await d.expect('Primită');
        },
        hold: 3000,
      },
    ],
  },
  {
    id: 'cadou',
    role: 'client',
    title: 'Tort livrat ca surpriză',
    who: 'Client care trimite un tort cu felicitare (livrarea se comandă până la 12:00).',
    icon: 'gift',
    steps: [
      {
        title: 'Alege tortul',
        body: 'Tort Red Velvet, direct din catalog.',
        act: async (d) => {
          await d.tapNear('Tort Red Velvet');
          await openCart(d);
        },
      },
      {
        title: 'Livrare la domiciliu',
        body: 'Scrie adresa unde ajunge tortul.',
        act: async (d) => {
          await d.tap('Livrare la domiciliu');
          await d.type('Strada, Număr', 'Str. Trandafirilor 21, ap. 4');
        },
      },
      {
        title: 'Îl face cadou',
        body: 'Bifează comanda cadou: destinatar și mesaj pe felicitare.',
        act: async (d) => {
          await d.tap('Surprinde pe cineva drag (Comandă Cadou)');
          await d.type('Ex: Maria Popescu', 'Maria');
          await d.type('Ex: La mulți ani', 'La mulți ani, mami! Te iubim!');
        },
      },
      {
        title: 'Trimite comanda',
        body: 'Plata se face la livrare; comanda ajunge la bucătărie.',
        act: async (d) => {
          await d.tap('La preluare / livrare');
          await d.tap('Trimite Comanda', { settle: 1400 });
          await d.expect('COMANDĂ ÎNREGISTRATĂ');
        },
        hold: 3200,
      },
    ],
  },
  {
    id: 'fidelitate',
    role: 'client',
    title: 'Card de fidelitate',
    who: 'Client cu 6 ștampile din 9.',
    icon: 'star',
    steps: [
      {
        title: 'Deschide clubul',
        body: 'Vede câte ștampile mai are până la prăjitura cadou.',
        act: async (d) => {
          await d.tap('Club Fidelitate', { index: -1 });
          await d.expect('Emanuela Loyalty Card');
        },
      },
      {
        title: 'Pașaportul dulce',
        body: 'Aromele pe care le-a gustat deja și ce mai are de încercat.',
        act: async (d) => {
          await d.scrollTo('Pașaportul Dulce Emanuela');
        },
      },
      {
        title: 'Arată codul la casă',
        body: 'Casiera scanează codul de membru și adaugă ștampila.',
        act: async (d) => {
          await d.tap('Arată Codul QR la Casă');
          await d.expect('Codul tău QR de Membru');
        },
        hold: 3000,
      },
    ],
  },
  {
    id: 'promo',
    role: 'client',
    title: 'Folosește un cod promoțional',
    who: 'Client care vede oferta de weekend.',
    icon: 'tag',
    steps: [
      {
        title: 'Deschide ofertele',
        body: 'Tabul „Oferte Exclusive”: reduceri, meniu secret, vouchere.',
        act: async (d) => {
          await d.tap('Oferte Exclusive', { index: -1 });
          await d.expect('Oferte Flash Limitate');
        },
      },
      {
        title: 'Vede codul',
        body: 'Monoporții -15% în weekend, cod WEEKEND15.',
        act: async (d) => {
          await d.tap('Folosește');
          await d.expect('Cod Promoțional');
        },
        hold: 2800,
      },
      {
        title: 'Voucherele lui',
        body: 'Felia cadou de ziua lui și clubul 9 + 1.',
        act: async (d) => {
          await d.tap('Gata, mulțumesc!');
          await d.scrollTo('Vouchere & Recompense VIP');
        },
      },
    ],
  },

  // ------------------------------------------------------------ Vizitator
  {
    id: 'fara-cont',
    role: 'guest',
    title: 'Vrea să comande fără cont',
    who: 'Vizitator: răsfoiește liber, contul i se cere la trimitere.',
    icon: 'lock',
    steps: [
      {
        title: 'Pune un tort în coș',
        body: 'Coșul merge și fără cont.',
        act: async (d) => {
          await d.tap('Torturi');
          await d.tapNear('Tort Choco Vanilla');
          await openCart(d);
        },
      },
      {
        title: 'Încearcă să trimită',
        body: 'Coșul îl anunță din timp că are nevoie de un cont gratuit; la trimitere i-l cere.',
        act: async (d) => {
          await d.tap('La preluare / livrare');
          await d.tap('Trimite Comanda', { settle: 1000 });
          await d.expect('Ai nevoie de cont');
        },
        hold: 2600,
      },
      {
        title: 'Își face cont',
        body: 'Nume, telefon, email și parolă (sau Google, Facebook, Apple).',
        act: async (d) => {
          await d.tap('Conectare / Cont nou');
          await d.tap('Cont nou');
          await d.type('Ex: Popescu', 'Dan Rusu');
          await d.type('Ex: 0755', '0700 000 300');
          await d.type('Ex: andrei', 'dan@exemplu.ro');
          await d.type('••', 'proba123');
          await d.tap('Cont nou', { index: -1, settle: 1200 });
          await d.expect('Bine ai venit în familia Laborator Emanuela!');
        },
        hold: 2400,
      },
      {
        title: 'Coșul l-a așteptat',
        body: 'După cont, aplicația îl duce direct înapoi în coș, cu tortul; trimite comanda.',
        act: async (d) => {
          await d.tap('OK');
          await d.expect('Modalitate Comandă:');
          await d.scrollTo('Metodă de Plată:');
          await sendOrder(d);
        },
        hold: 3200,
      },
    ],
  },

  // ------------------------------------------------------------ Bucătar
  {
    id: 'kds',
    role: 'kitchen',
    title: 'Pregătește o comandă nouă',
    who: 'Bucătar: comanda Mariei, 4 Mousse Baby Pink.',
    icon: 'chef',
    steps: [
      {
        title: 'Vede doar comenzile noi',
        body: 'Panoul bucătăriei, filtrul „Noi (În așteptare)”.',
        act: async (d) => {
          await d.tap('🟡 Noi (În așteptare)');
          await d.expect('Maria Ionescu');
        },
      },
      {
        title: 'Începe prepararea',
        body: 'Comanda Mariei trece în „În preparare”.',
        act: async (d) => {
          await d.tap('Toate');
          await d.tapWithin('Maria Ionescu', 'Începe Prepararea');
          await d.expectWithin('Maria Ionescu', 'În preparare');
        },
      },
      {
        title: 'Comanda e gata',
        body: 'O marchează gata; staff-ul o vede la „Gata”.',
        act: async (d) => {
          await d.tapWithin('Maria Ionescu', 'Gata de Ridicare / Pe Drum');
          await d.expectWithin('Maria Ionescu', 'Predă clientului');
        },
        hold: 2600,
      },
    ],
  },

  // ------------------------------------------------------------ Staff
  {
    id: 'predare',
    role: 'staff',
    title: 'Predă o comandă pe cod',
    who: 'Staff: Ana arată codul 482913 pentru tortul ei.',
    icon: 'store',
    steps: [
      {
        title: 'Deschide verificarea',
        body: 'Tabul „Scanează”: QR-ul clientului sau codul de 6 cifre.',
        act: async (d) => {
          await d.tap('Scanează');
          await d.expect('Scanează Comandă sau Client');
        },
      },
      {
        title: 'Introduce codul',
        body: 'Camera nu pornește în prototip; codul se scrie de mână.',
        act: async (d) => {
          await d.type('000000', '482913');
          await d.tap('Verifică');
          await d.expect('COMANDĂ IDENTIFICATĂ');
          await d.expect('Ana Kovacs');
        },
        hold: 2600,
      },
      {
        title: 'Încasează și predă',
        body: 'Nu e plătită online: confirmă încasarea la POS, apoi predă.',
        act: async (d) => {
          await d.scrollTo('VERIFICĂ PRODUSELE');
          await d.tap('Confirmă predarea');
          await d.expect('Confirmă predarea', { timeout: 3000 });
          await d.tap('Am încasat și predau', { settle: 1200 });
          await d.expect('Predare confirmată');
        },
        hold: 2600,
      },
    ],
  },

  // ------------------------------------------------------------ Curier
  {
    id: 'predare-lista',
    role: 'staff',
    title: 'Predare din listă, doar cu codul',
    who: 'Staff: tortul Anei e gata; comanda nu se închide fără codul ei.',
    icon: 'store',
    steps: [
      {
        title: 'Comanda e gata',
        body: 'În lista de comenzi, la Ana Kovacs: butonul „Predă clientului”.',
        act: async (d) => {
          await d.expectWithin('Ana Kovacs', 'Predă clientului');
          await d.tapWithin('Ana Kovacs', 'Predă clientului', { settle: 900 });
          await d.expect('Cere clientului codul de ridicare (6 cifre)');
        },
        hold: 2600,
      },
      {
        title: 'Un cod greșit nu trece',
        body: 'Casiera scrie ce aude; dacă nu se potrivește, comanda rămâne deschisă.',
        act: async (d) => {
          await d.type('••••••', '111111');
          await d.tap('Verifică și predă', { settle: 700 });
          await d.expect('Codul nu se potrivește cu această comandă. Cere-i clientului să-l citească din aplicație sau scanează QR-ul.');
        },
        hold: 3000,
      },
      {
        title: 'Codul corect: predată',
        body: 'Ana citește 482913 din aplicație; comanda se închide, iar ștampila vine automat.',
        act: async (d) => {
          await d.type('••••••', '482913');
          await d.tap('Verifică și predă', { settle: 1200 });
          await d.gone('Cere clientului codul de ridicare (6 cifre)');
          await d.expectWithin('Ana Kovacs', 'Finalizată');
        },
        hold: 2800,
      },
    ],
  },
  {
    id: 'livrare',
    role: 'delivery',
    title: 'Livrează o comandă',
    who: 'Curier: macarons și cake pops pentru Elena.',
    icon: 'bike',
    steps: [
      {
        title: 'Ce e de livrat',
        body: 'Comenzile gata, cu adresa și modul de plată.',
        act: async (d) => {
          await d.tap('📦 Gata / Pe drum');
          await d.expect('Elena Szabo');
        },
      },
      {
        title: 'Livrat',
        body: 'Încasează la ușă și confirmă: comanda nu se închide dintr-o atingere scăpată.',
        act: async (d) => {
          await d.tapWithin('Elena Szabo', 'Marchează livrată');
          await d.tap('Da, livrată');
          await d.gone('Elena Szabo');
        },
        hold: 2600,
      },
    ],
  },

  // ------------------------------------------------------------ Admin
  {
    id: 'traseu',
    role: 'admin',
    title: 'O comandă, de la client la vitrină',
    who: 'Aceeași comandă văzută de client, bucătar și staff, pe codul ei.',
    icon: 'route',
    as: 'client',
    keepWorld: true,
    steps: [
      {
        title: 'Clientul comandă',
        body: 'Ioana trimite două Mousse Baby Blue și primește un cod.',
        act: async (d, run) => {
          await d.tapNear('Mousse Baby Blue');
          await d.tapNear('Mousse Baby Blue');
          await openCart(d);
          await d.tap('Ridicare din locație');
          await d.tap('Cartierul Unirii');
          await sendOrder(d);
          run.code = await d.readAfter('COD RIDICARE');
        },
      },
      {
        title: 'Bucătarul o vede imediat',
        body: 'Telefonul devine al bucătarului; comanda Ioanei e prima.',
        act: async (d, run) => {
          await run.switchRole('kitchen', READY.kitchen);
          await d.expect('Ioana Pop');
        },
      },
      {
        title: 'O pregătește',
        body: 'În preparare, apoi gata.',
        act: async (d) => {
          await d.tapWithin('Ioana Pop', 'Începe Prepararea');
          await d.tapWithin('Ioana Pop', 'Gata de Ridicare / Pe Drum');
          await d.expectWithin('Ioana Pop', 'Predă clientului');
        },
      },
      {
        title: 'Staff-ul verifică codul',
        body: 'La vitrină, Ioana spune codul; apare exact comanda ei.',
        act: async (d, run) => {
          await run.switchRole('staff', READY.staff);
          await d.tap('Scanează');
          await d.type('000000', run.code);
          await d.tap('Verifică');
          await d.expect('Ioana Pop');
        },
      },
      {
        title: 'Predarea',
        body: 'Încasează la POS și predă.',
        act: async (d) => {
          await d.scrollTo('VERIFICĂ PRODUSELE');
          await d.tap('Confirmă predarea');
          await d.tap('Am încasat și predau', { settle: 1200 });
          await d.expect('Predare confirmată');
        },
        hold: 2800,
      },
    ],
  },
  {
    id: 'roluri',
    role: 'admin',
    title: 'Lucrează în locul altui rol',
    who: 'Admin: comută modul de lucru din panou.',
    icon: 'swap',
    steps: [
      {
        title: 'Comută modul',
        body: 'Butonul „Mod”: Admin, Bucătar, Staff, Curier sau vezi ca client.',
        act: async (d) => {
          await d.tap('Mod');
          await d.expect('👩‍🍳 Bucătar');
        },
      },
      {
        title: 'Devine bucătar',
        body: 'Panoul se schimbă în cel al bucătăriei.',
        act: async (d) => {
          await d.tap('👩‍🍳 Bucătar');
          await d.expect('👑 Admin · 👩‍🍳 Bucătar / Laborator');
        },
        hold: 2800,
      },
    ],
  },
];

// Fiecare grup de campanie își fixează campania; restul cazurilor merg cu cea aleasă în panou.
for (const c of cases) {
  if (c.role === 'craciun') c.campaign = 'craciun';
  if (c.role === 'paste') { c.campaign = 'paste'; c.as = c.as || 'client'; }
  c.ready = c.ready || READY[c.as || c.role] || READY.client;
}

export const casesFor = (roleId) => cases.filter((c) => c.role === roleId);
