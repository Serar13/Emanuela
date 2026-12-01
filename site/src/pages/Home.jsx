import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { getActiveProducts, getApprovedReviews } from '../services/catalog';
import { getPublishedArticles, getSiteContent } from '../services/content';
import './Home.css';

const FALLBACK_REVIEWS = [
  {
    id: 'alexandra-nemes',
    name: 'Alexandra Nemes',
    text: 'Foarte bun tortul comandat pentru botezul fiului nostru. Candy bar-ul a fost la fel de delicios!',
  },
  {
    id: 'kristina-cuc',
    name: 'Kristina Cuc',
    text: 'Super delicii, super pufoșenii. Bunătate în fiecare detaliu.',
  },
  {
    id: 'andreea-suciu',
    name: 'Andreea Liliana Suciu',
    text: 'Sunteți enervanți de perfecți! Cele mai bune produse!',
  },
];

const DEFAULT_COLLECTIONS = [
  {
    number: '01',
    title: 'Torturi cu poveste',
    text: 'Aniversări, nunți și zile care merită un tort creat doar pentru ele.',
    image: '/images/editorial/cake-square-02.jpeg',
    to: '/meniu',
  },
  {
    number: '02',
    title: 'Candy bar',
    text: 'Un colț dulce construit în jurul oamenilor, temei și atmosferei evenimentului.',
    image: '/images/candy-bar-category.jpg',
    to: '/candy-bar',
  },
  {
    number: '03',
    title: 'Mici bunătăți',
    text: 'Monoporții, macarons și prăjituri artizanale pentru momentele de zi cu zi.',
    image: '/images/editorial/event-wide.jpeg',
    to: '/meniu',
  },
];

const DEFAULT_JOURNAL = [
  {
    category: 'Ghid Emanuela',
    title: 'Cum comanzi un tort online?',
    text: 'De la numărul de porții la compoziție și decor: pașii unei comenzi fără surprize.',
    image: '/images/editorial/pastry-square-01.jpeg',
    href: 'https://laboratoremanuela.ro/cum-comanzi-un-tort-online/',
  },
  {
    category: 'Evenimente',
    title: '7 pași pentru un Candy Bar de vis',
    text: 'Gramaj, varietate, culori și detalii care transformă masa de desert într-un punct de atracție.',
    image: '/images/candy-bar-02.png',
    href: 'https://laboratoremanuela.ro/7-pasi-pentru-un-candy-bar-de-vis/',
  },
  {
    category: 'Din laborator',
    title: 'Cine suntem și de ce facem ce facem',
    text: 'O afacere de familie crescută în jurul deserturilor și al momentelor importante.',
    image: '/images/editorial/atelier-seasonal.jpg',
    href: 'https://laboratoremanuela.ro/cine-suntem-si-de-ce-facem-ce-facem/',
  },
];

const HOME_COPY = {
  ro: {
    hero: { eyebrow: 'Laborator de prăjituri · Târgu Mureș', title: 'Momentele mari încep cu o linguriță.', lead: 'Deserturi artizanale, torturi și candy bar-uri create pentru zilele pe care vrei să le ții minte.', menu: 'Descoperă bunătățile', event: 'Planifică un eveniment' },
    collections: [
      { title: 'Torturi cu poveste', text: 'Aniversări, nunți și zile care merită un tort creat doar pentru ele.' },
      { title: 'Candy bar', text: 'Un colț dulce construit în jurul oamenilor, temei și atmosferei evenimentului.' },
      { title: 'Mici bunătăți', text: 'Monoporții, macarons și prăjituri artizanale pentru momentele de zi cu zi.' },
    ],
    story: { title: 'Nu facem doar deserturi. Facem parte din poveste.', text: 'Botezul, nunta, aniversarea sau desertul de duminică sunt amintiri. Noi venim cu texturile, culorile și gustul care le rămân alături.', quote: 'Lingurițe de bunătate, pregătite cu mult drag.' },
    event: { title: 'Un Candy Bar care atrage toate privirile. Și poftele.', text: 'Alege numărul de invitați, gramajul și stilul evenimentului. Calculatorul îți oferă o estimare, iar echipa Emanuela construiește oferta finală.' },
  },
  en: {
    hero: { eyebrow: 'Pastry laboratory · Târgu Mureș', title: 'Big moments begin with a spoonful.', lead: 'Artisanal desserts, cakes and candy bars created for the days you want to remember.', menu: 'Discover the sweets', event: 'Plan an event' },
    collections: [
      { title: 'Cakes with a story', text: 'Birthdays, weddings and days that deserve a cake created just for them.' },
      { title: 'Candy bar', text: 'A sweet corner built around people, the theme and the atmosphere of the event.' },
      { title: 'Little delights', text: 'Individual desserts, macarons and artisanal pastries for everyday moments.' },
    ],
    story: { title: 'We do not only make desserts. We become part of the story.', text: 'A baptism, wedding, birthday or Sunday dessert becomes a memory. We bring the textures, colours and taste that stay with it.', quote: 'Spoonfuls of goodness, prepared with love.' },
    event: { title: 'A Candy Bar that attracts every eye. And every craving.', text: 'Choose the guest count, portions and event style. The calculator gives you an estimate, and the Emanuela team builds the final offer.' },
  },
  hu: {
    hero: { eyebrow: 'Cukrászműhely · Marosvásárhely', title: 'A nagy pillanatok egy kanál édességgel kezdődnek.', lead: 'Kézműves desszertek, torták és candy barok azokhoz a napokhoz, amelyekre emlékezni szeretnél.', menu: 'Fedezd fel az édességeket', event: 'Tervezz eseményt' },
    collections: [
      { title: 'Torták történettel', text: 'Születésnapok, esküvők és napok, amelyek egy csak nekik készült tortát érdemelnek.' },
      { title: 'Candy bar', text: 'Édes sarok, amely az emberek, a téma és az esemény hangulata köré épül.' },
      { title: 'Apró finomságok', text: 'Monodesszertek, macaronok és kézműves sütemények a mindennapi pillanatokhoz.' },
    ],
    story: { title: 'Nem csak desszerteket készítünk. A történet részévé válunk.', text: 'A keresztelő, az esküvő, a születésnap vagy a vasárnapi desszert emlék. Mi adjuk hozzá az ízeket, színeket és textúrákat.', quote: 'Kanálnyi jóság, szeretettel készítve.' },
    event: { title: 'Candy Bar, amely minden tekintetet és vágyat magához vonz.', text: 'Válaszd ki a vendégek számát, az adagokat és az esemény stílusát. A kalkulátor becslést ad, az Emanuela csapat pedig elkészíti a végleges ajánlatot.' },
  },
};

// candy-bar-01/02.png sunt liste de prețuri (grafice cu text), nu fotografii: pe cardurile din prima
// pagină apare o poză adevărată, chiar dacă în „Conținut site” e încă setată lista de prețuri.
const photoOnly = (src) => (/candy-bar-0[12]\.png$/.test(src || '') ? null : src);

export default function Home() {
  const { locations, language } = useApp();
  const [products, setProducts] = useState([]);
  const [reviews, setReviews] = useState(FALLBACK_REVIEWS);
  const [content, setContent] = useState({});
  const [articles, setArticles] = useState(DEFAULT_JOURNAL);

  useEffect(() => {
    let active = true;
    Promise.all([getActiveProducts(), getApprovedReviews(), getSiteContent('home'), getPublishedArticles()])
      .then(([productRows, reviewRows, homeContent, articleRows]) => {
        if (!active) return;
        const featured = productRows.filter((product) => product.featured);
        setProducts((featured.length ? featured : productRows).slice(0, 3));
        if (reviewRows.length) setReviews(reviewRows.slice(0, 3));
        if (homeContent) setContent(homeContent);
        if (articleRows.length) setArticles(articleRows.slice(0, 3));
      })
      .catch((error) => console.error('Home content failed:', error));
    return () => { active = false; };
  }, []);

  const copy = HOME_COPY[language] || HOME_COPY.ro;
  const collections = DEFAULT_COLLECTIONS.map((item, index) => {
    const key = index + 1;
    return {
      ...item,
      title: copy.collections[index].title,
      text: copy.collections[index].text,
      image: photoOnly(content[`collection${key}Image`]) || item.image,
    };
  });
  const heroTitle = copy.hero.title;
  const heroWords = heroTitle.split(' ');
  const heroAccent = heroWords.pop();

  return (
    <div className="em-home">
      <section className="em-hero">
        <div className="em-hero-visual" aria-hidden="true">
          <div className="em-hero-image-main">
            <img src={content.heroImage || '/images/hero-events-wide.jpeg'} alt="" />
          </div>
        </div>
        <div className="em-hero-copy">
          <p className="em-eyebrow">{copy.hero.eyebrow}</p>
          <h1>{heroWords.join(' ')} <em>{heroAccent}</em></h1>
          <p className="em-hero-lead">
            {copy.hero.lead}
          </p>
          <div className="em-hero-actions">
            <Link className="em-button em-button-primary" to="/meniu">{copy.hero.menu}</Link>
            <Link className="em-text-link" to="/candy-bar">{copy.hero.event} <span>↗</span></Link>
          </div>
        </div>
      </section>

      <div className="em-ribbon" aria-hidden="true">
        <span>Torturi aniversare</span><i>✦</i><span>Prăjituri</span><i>✦</i>
        <span>Candy bar</span><i>✦</i><span>Evenimente</span><i>✦</i><span>Monoporții</span>
      </div>

      <section className="em-section em-collections" id="colectii">
        <header className="em-section-head">
          <div><p className="em-eyebrow">Alege momentul</p><h2>Bunătate, în toate formele ei.</h2></div>
          <p>De la o prăjitură luată în drum spre casă până la masa dulce a unui eveniment cu sute de invitați.</p>
        </header>

        <div className="em-collection-grid">
          {collections.map((collection) => (
            <Link className="em-collection-card" to={collection.to} key={collection.title}>
              <img src={collection.image} alt={collection.title} />
              <span className="em-card-number">{collection.number}</span>
              <div className="em-collection-copy">
                <h3>{collection.title}</h3>
                <p>{collection.text}</p>
                <span className="em-card-link">Explorează <b>↗</b></span>
              </div>
            </Link>
          ))}
        </div>
      </section>

      <section className="em-section em-products-section" id="vitrina">
        <div className="em-products-intro">
          <p className="em-eyebrow">Din vitrină</p>
          <h2>Preferatele<br /><em>momentului.</em></h2>
          <p>Texturi fine, gusturi familiare și mici surprize care se schimbă odată cu sezonul.</p>
          <Link className="em-text-link dark" to="/meniu">Vezi meniul complet <span>→</span></Link>
        </div>

        <div className="em-product-strip">
          {(products.length ? products : [
            { id: 'pink', name: 'Mousse Baby Pink', image: '/images/mousse-baby-pink.jpeg', price: 16 },
            { id: 'choco', name: 'Tort Choco Vanilla', image: '/images/tort-choco-vanilla.jpeg', price: 127.5 },
            { id: 'macarons', name: 'Macarons', image: '/images/macarons.jpg', price: 90 },
          ]).map((product, index) => (
            <Link className="em-product-editorial" to="/meniu" key={product.id}>
              <div className="em-product-image">
                <img src={product.image} alt={product.name} />
                {index === 0 && <span>Alegerea casei</span>}
              </div>
              <div><h3>{product.name}</h3><p>{Number(product.price).toFixed(2)} lei</p></div>
            </Link>
          ))}
        </div>
      </section>

      <section className="em-app-showcase" id="aplicatie">
        <div className="em-app-copy">
          <p className="em-eyebrow">Emanuela, mereu aproape</p>
          <h2>Toată bunătatea,<br /><em>în buzunarul tău.</em></h2>
          <p className="em-app-lead">
            Descoperă meniul actualizat, comandă mai simplu și transformă fiecare vizită într-o recompensă.
          </p>

          <div className="em-app-benefits">
            <div><span>01</span><p><strong>Meniu complet</strong>Produse, imagini și prețuri actualizate.</p></div>
            <div><span>02</span><p><strong>Club de fidelitate</strong>Puncte, vouchere și surprize doar pentru tine.</p></div>
            <div><span>03</span><p><strong>Comandă & ridică</strong>Plătești în aplicație și ridici fără să mai stai la coadă.</p></div>
            <div><span>04</span><p><strong>Oferte exclusive</strong>Primești primul noutățile din laborator.</p></div>
          </div>

          <div className="em-app-downloads">
            <a className="em-download-pill em-pill-apple" href="https://apps.apple.com/ro/app/laborator-emanuela" target="_blank" rel="noopener noreferrer" aria-label="Descarcă aplicația Laborator Emanuela din App Store">
              <div className="em-pill-icon">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M17.05 20.28c-.98.95-2.05.8-3.08.35-1.09-.46-2.09-.48-3.24 0-1.44.62-2.2.44-3.06-.35C2.79 15.25 3.51 7.59 9.05 7.31c1.33.07 2.26.73 3.04.78 1.17-.24 2.29-.93 3.54-.84 1.5.12 2.63.71 3.38 1.8-3.09 1.85-2.36 5.92.48 7.06-.57 1.5-1.31 2.99-2.44 4.17ZM12.03 7.25C11.88 5.02 13.69 3.18 15.77 3c.29 2.58-2.34 4.5-3.74 4.25Z"/></svg>
              </div>
              <div className="em-pill-content">
                <small>În curând pe</small>
                <strong>App Store</strong>
              </div>
            </a>

            <a className="em-download-pill em-pill-google" href="https://play.google.com/store/apps/details?id=ro.laboratoremanuela.app" target="_blank" rel="noopener noreferrer" aria-label="Descarcă aplicația Laborator Emanuela din Google Play">
              <div className="em-pill-icon em-icon-play">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.18 23.75c.33.18.72.23 1.14.07l12.39-7.15-2.75-2.75L3.18 23.75Zm-1-21.86C2.07 2.2 2 2.57 2 3v18c0 .43.07.8.18 1.11l10.8-10.11L2.18 1.89Zm18.89 8.25-2.91-1.68-3.21 3.54 3.21 3.54 2.93-1.69c1.21-.7 1.21-1.82-.02-2.71ZM4.32.18C3.9.02 3.51.07 3.18.25l10.78 9.83 2.75-2.75L4.32.18Z"/></svg>
              </div>
              <div className="em-pill-content">
                <small>În curând pe</small>
                <strong>Google Play</strong>
              </div>
            </a>

            <a className="em-download-pill em-pill-apk" href="/downloads/laborator-emanuela.apk" download="laborator-emanuela.apk" aria-label="Descarcă APK-ul Laborator Emanuela pentru Android">
              <div className="em-pill-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24"><path d="M7.5 3.5 5.9 1.9l.7-.7 1.9 1.9A8.7 8.7 0 0 1 12 2.4c1.3 0 2.5.3 3.5.8l1.9-1.9.7.7-1.6 1.6A8.5 8.5 0 0 1 20 10H4a8.5 8.5 0 0 1 3.5-6.5ZM8.8 7.2a.8.8 0 1 0 0-1.6.8.8 0 0 0 0 1.6Zm6.4 0a.8.8 0 1 0 0-1.6.8.8 0 0 0 0 1.6ZM5 11h14v7.5a2 2 0 0 1-2 2h-1v2h-1.5v-2h-5v2H8v-2H7a2 2 0 0 1-2-2V11Z"/></svg>
              </div>
              <div className="em-pill-content">
                <small>Descarcă direct</small>
                <strong>APK Android</strong>
              </div>
            </a>
          </div>
        </div>

        <div className="em-app-phones" aria-label="Capturi din aplicația Laborator Emanuela">
          <div className="em-phone em-phone-menu">
            <div className="em-phone-frame"><i></i><img src="/images/app/app-menu.jpg" alt="Meniul aplicației Laborator Emanuela" /></div>
          </div>
          <div className="em-phone em-phone-loyalty">
            <div className="em-phone-frame"><i></i><img src="/images/app/app-loyalty.jpg" alt="Clubul de fidelitate Laborator Emanuela" /></div>
          </div>
          <div className="em-phone em-phone-reservations">
            <div className="em-phone-frame"><i></i><img src="/images/app/app-reservations.jpg" alt="Comandă pentru ridicare în aplicația Laborator Emanuela" /></div>
          </div>
          <span className="em-phone-label em-phone-label-menu">Meniu</span>
          <span className="em-phone-label em-phone-label-loyalty">Fidelitate</span>
          <span className="em-phone-label em-phone-label-reservations">Ridicare</span>
        </div>
      </section>

      <section className="em-story">
        <div className="em-story-image">
          <img src={content.storyImage || '/images/editorial/atelier-seasonal.jpg'} alt="Selecție pregătită în laborator" />
          <span className="em-script-note">aproape 20 de ani<br />de bunătate</span>
        </div>
        <div className="em-story-copy">
          <p className="em-eyebrow">Din laborator</p>
          <h2>{copy.story.title}</h2>
          <p>{copy.story.text}</p>
          <blockquote>„{copy.story.quote}”</blockquote>
          <Link className="em-button em-button-light" to="/despre-noi">Povestea Emanuela</Link>
        </div>
      </section>

      <section className="em-section em-event-feature">
        <div className="em-event-copy">
          <p className="em-eyebrow">Evenimente cu bun gust</p>
          <h2>{copy.event.title}</h2>
          <p>{copy.event.text}</p>
          <ul>
            <li>pachete Basic, Premium și Deluxe</li>
            <li>recomandare de gramaj pentru fiecare invitat</li>
            <li>opțiuni pentru nuntă, botez și corporate</li>
          </ul>
          <Link className="em-button em-button-primary" to="/candy-bar">Deschide calculatorul</Link>
        </div>
        <div className="em-event-collage">
          <img className="em-event-large" src={photoOnly(content.eventImage) || '/images/candy-bar-category.jpg'} alt="Candy bar Emanuela" />
          <img className="em-event-small" src={content.eventDetailImage || '/images/wedding-cake-flowers.jpg'} alt="Tort de nuntă Emanuela" />
          <div className="em-event-badge"><strong>150 g</strong><span>recomandarea noastră / invitat</span></div>
        </div>
      </section>

      <section className="em-testimonials">
        <header><p className="em-eyebrow">Spus de voi</p><h2>Bunătatea se povestește mai departe.</h2></header>
        <div className="em-review-grid">
          {reviews.map((review, index) => (
            <article className="em-review" key={review.id || review.name}>
              <span className="em-review-index">0{index + 1}</span>
              <p>“{review.text}”</p>
              <footer><span>★★★★★</span><strong>{review.name}</strong></footer>
            </article>
          ))}
        </div>
      </section>

      <section className="em-section em-journal">
        <header className="em-section-head">
          <div><p className="em-eyebrow">Jurnal Emanuela</p><h2>Din culisele momentelor dulci.</h2></div>
          <p>Idei, recomandări și răspunsuri utile înainte de următoarea comandă sau următorul eveniment.</p>
        </header>
        <div className="em-journal-grid">
          {articles.map((article) => (
            <Link to={article.id ? `/jurnal/${article.id}` : article.href} className="em-journal-card" key={article.id || article.title}>
              <img src={article.imageUrl || article.image} alt="" />
              <span>{article.category}</span><h3>{article.title}</h3><p>{article.excerpt || article.text}</p><b>Citește articolul →</b>
            </Link>
          ))}
        </div>
        <Link className="em-text-link dark" to="/jurnal">Vezi toate articolele <span>→</span></Link>
      </section>

      <section className="em-locations">
        <div><p className="em-eyebrow">Ne vedem la Emanuela</p><h2>Patru locuri.<br />Aceeași bunătate.</h2></div>
        <div className="em-location-list">
          {(locations.length ? locations : [
            { id: 'unirii', name: 'Târgu Mureș · Unirii', address: 'Strada Ciucului nr. 12' },
            { id: 'tudor', name: 'Târgu Mureș · Tudor', address: 'Bulevardul Pandurilor 114–116' },
            { id: 'campia', name: 'Câmpia Turzii', address: 'Strada 1 Decembrie 1918 nr. 3–5' },
            { id: 'experience', name: 'Emanuela Experience', address: 'Strada Bartók Béla nr. 1–3' },
          ]).map((location) => (
            <Link to="/contact" key={location.id}>
              <span>{location.name.replace('Laborator Emanuela ', '')}</span><small>{location.address}</small><b>↗</b>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
