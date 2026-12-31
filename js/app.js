import { showBookSearch } from './book-search.js';
import { showCollections, collectionGroups } from './collections.js';
import { el, btn, icon, iconButton } from './ui.js';
import { bookCard, spotlight } from './shelf.js';
import { dayKey, readingHistory, periods, duration, languageOf, searchFor, shelfBooks, markdown } from './reading.js';
import { installBookLinks, chapterAt, prepareBookChapters, restoreBookLocations, isInteractiveSwipeTarget, displayWithResumeRecovery } from './book-navigation.js';
import { get, put, remove, storageSummary, downloadedIds } from './storage.js';

const $ = s => document.querySelector(s);
const uid = () => crypto.randomUUID ? crypto.randomUUID() : Array.from(crypto.getRandomValues(new Uint8Array(16)), v => v.toString(16).padStart(2, '0')).join('');

let readerRequest = 0;
let returnFocus;
let firstDisplay;
let books = [], annotations = [], vocabulary = [], sessions = [];
let current = null, book = null, rendition = null, selected = null;
let view = 'library', query = '', sort = 'recent', list = false, filter = 'all', category = '';
let downloads = new Set();
let collection = '', language = '', statusFilter = '', refining = false;
let activity = Date.now();
function noteActivity() {
  const now = Date.now();
  if (now - activity > 120000) flushReading(now);
  activity = now;
}
let statsPeriod = 'daily';
let deferredInstallPrompt = null;

const isInstalledApp = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault();
  deferredInstallPrompt = event;
  if (view === 'settings') render();
});

window.addEventListener('appinstalled', () => {
  deferredInstallPrompt = null;
  toast('Leaf Reader installed.');
  if (view === 'settings') render();
});

let prefs = {
  goal: 20, list: false, sort: 'recent',
  font: 'Georgia',
  size: 19,
  line: 1.7,
  width: 850,
  theme: 'paper',
  flow: 'paginated',
  spread: 'none',
  target: 'ta',
  weight: 400,
  letter: 0,
  word: 0,
  paragraph: 1,
  align: 'left',
  margin: 20
};

const palettes = {
  light: ['#ffffff', '#263d31'],
  paper: ['#f7f8f4', '#263d31'],
  sepia: ['#f4ead5', '#4b3b27'],
  dark: ['#202622', '#dce4da'],
  oled: ['#000000', '#eeeeee']
};

const langs = {
  ta: 'Tamil',
  en: 'English',
  hi: 'Hindi',
  ml: 'Malayalam',
  te: 'Telugu',
  kn: 'Kannada',
  fr: 'French',
  es: 'Spanish',
  de: 'German',
  ja: 'Japanese',
  ko: 'Korean',
  zh: 'Chinese'
};

const demos = [
  { id: 'demo-garden', title: 'The Secret Garden', author: 'Frances Hodgson Burnett', color: '#cbd2bd', symbol: '❧', category: "Children & Fairy Tales", path: "children-fairy-tales/garden.epub" },
  { id: 'demo-walden', title: 'Walden', author: 'Henry David Thoreau', color: '#485c50', ink: '#e9e6cf', symbol: '♧', category: "Philosophy & Psychology", path: "philosophy-psychology/walden.epub" },
  { id: 'demo-pride', title: 'Pride and Prejudice', author: 'Jane Austen', color: '#e3d5c7', symbol: '❦', category: "Literature", path: "literature/pride.epub" },
  { id: 'demo-alice', title: 'Alice’s Adventures in Wonderland', author: 'Lewis Carroll', color: '#b1c4ca', symbol: '♠', category: "Children & Fairy Tales", path: "children-fairy-tales/alice.epub" },
  { id: 'demo-room', title: 'The Art of Slowing Down', author: 'Leaf Reader', color: '#d6bbad', symbol: '◒', category: "Personal Development & Economics", path: "personal-development-economics/room.epub" },
  { id: 'demo-siddhartha', title: 'Siddhartha', author: 'Hermann Hesse', color: '#d3bc7b', symbol: '☼', category: "Philosophy & Psychology", path: "philosophy-psychology/siddhartha.epub" },
  { id: 'demo-gita-children', title: 'பகவத் கீதை (சிறுவர் பதிப்பு)', author: 'சி. சுப்ரமணிய பாரதியார்', color: '#c27b38', ink: '#fff9ee', symbol: 'ॐ', category: "Children & Fairy Tales", path: "children-fairy-tales/Bhagavad-Gita-Tamil-Children-Friendly.epub", language: 'ta' },
  { id: 'demo-sattam-arivom', title: 'சட்டம் அறிவோம்', author: 'சட்ட வழிகாட்டி', color: '#3d5a80', ink: '#f0f4f8', symbol: '⚖', category: "Law", path: "law/Sattam_Arivom_Tamil_Legal_Guide.epub", language: 'ta' },
  { id: "book-ta-detective-durga", title: "துப்பறியும் துர்கா", author: "தீக்கதிர்", color: "#6f5b4b", ink: "#fffaf0", symbol: "◈", category: "Children & Fairy Tales", path: "children-fairy-tales/detective_durga.epub", language: "ta" },
  { id: "book-ta-hercules", title: "ஹெர்க்குலிஸ்", author: "தியாகி ப.ராமசாமி", color: "#4f6480", ink: "#fffaf0", symbol: "✦", category: "Children & Fairy Tales", path: "children-fairy-tales/hercules.epub", language: "ta" },
  { id: "book-ta-appam-thindra-muyal", title: "அப்பம் தின்ற முயல்", author: "பாவலர் நாரா. நாச்சியப்பன்", color: "#7a6048", ink: "#fffaf0", symbol: "♧", category: "Children & Fairy Tales", path: "children-fairy-tales/appam_thindra_muyal.epub", language: "ta" },
  { id: "book-ta-thirupumunai", title: "திருப்புமுனை – சிறுவர் நாவல் – மணவை முஸ்தபா", author: "மணவை முஸ்தபா", color: "#5f6d46", ink: "#fffaf0", symbol: "☼", category: "Children & Fairy Tales", path: "children-fairy-tales/thirupumunai.epub", language: "ta" },
  { id: "book-ta-maanavamaharaja", title: "மாணவ மஹாராஜா – என். சொக்கன்", author: "என். சொக்கன்", color: "#70586f", ink: "#fffaf0", symbol: "⌘", category: "Children & Fairy Tales", path: "children-fairy-tales/maanavamaharaja.epub", language: "ta" },
  { id: "book-ta-kaviyaubathalaivan", title: "காவிய உபதலைவன் – என். சொக்கன்", author: "என். சொக்கன்", color: "#486c72", ink: "#fffaf0", symbol: "◇", category: "Children & Fairy Tales", path: "children-fairy-tales/kaviyaubathalaivan.epub", language: "ta" },
  { id: "book-ta-puthaiyal-theevu", title: "புதையல் தீவு", author: "பா. ராகவன்", color: "#76565a", ink: "#fffaf0", symbol: "❖", category: "Children & Fairy Tales", path: "children-fairy-tales/puthaiyal-theevu.epub", language: "ta" },
  { id: "book-ta-the-cathedral-and-the-bazaar", title: "பேராலயமும் சந்தையும்", author: "எரிக் ரேமண்ட்", color: "#466b5b", ink: "#fffaf0", symbol: "❧", category: "Programming & Computer Science", path: "programming-computer-science/the_cathedral_and_the_bazaar.epub", language: "ta" },
  { id: "book-ta-learn-pandas-in-tamil", title: "எளிய தமிழில் Pandas", author: "து. நித்யா", color: "#6f5b4b", ink: "#fffaf0", symbol: "◈", category: "Programming & Computer Science", path: "programming-computer-science/learn_pandas_in_tamil.epub", language: "ta" },
  { id: "book-ta-learn-machine-learning-in-tamil", title: "எளிய தமிழில் Machine Learning", author: "து. நித்யா", color: "#4f6480", ink: "#fffaf0", symbol: "✦", category: "Programming & Computer Science", path: "programming-computer-science/learn_machine_learning_in_tamil.epub", language: "ta" },
  { id: "book-ta-learn-bigdata-in-tamil", title: "எளிய தமிழில் Big Data", author: "து. நித்யா", color: "#7a6048", ink: "#fffaf0", symbol: "♧", category: "Programming & Computer Science", path: "programming-computer-science/learn-bigdata-in-tamil.epub", language: "ta" },
  { id: "book-ta-learn-agine-scrum-in-tamil", title: "எளிய தமிழில் Agile/Scrum", author: "இரா. அசோகன்", color: "#5f6d46", ink: "#fffaf0", symbol: "☼", category: "Programming & Computer Science", path: "programming-computer-science/learn-agine-scrum-in-tamil.epub", language: "ta" },
  { id: "book-ta-free-software", title: "கட்டற்ற மென்பொருள்", author: "ம. ஸ்ரீ. ராமதாஸ்", color: "#70586f", ink: "#fffaf0", symbol: "⌘", category: "Programming & Computer Science", path: "programming-computer-science/free-software.epub", language: "ta" },
  { id: "book-ta-learn-mysql-in-tamil", title: "எளிய தமிழில் MySQL", author: "து. நித்யா", color: "#486c72", ink: "#fffaf0", symbol: "◇", category: "Programming & Computer Science", path: "programming-computer-science/learn-mysql-in-tamil.epub", language: "ta" },
  { id: "book-ta-karpom-computer-news", title: "கற்போம் – கணிணி செய்திகள்", author: "பிரபு கிருஷ்ணா புத்தகம் குறித்த கூடுதல் தகவல்", color: "#76565a", ink: "#fffaf0", symbol: "❖", category: "Programming & Computer Science", path: "programming-computer-science/karpom-computer-news.epub", language: "ta" },
  { id: "book-ta-learn-gnulinux-in-tamil-part1", title: "எளிய தமிழில் GNU/Linux பாகம் – 1", author: "து. நித்யா", color: "#466b5b", ink: "#fffaf0", symbol: "❧", category: "Programming & Computer Science", path: "programming-computer-science/learn-gnulinux-in-tamil-part1.epub", language: "ta" },
  { id: "book-ta-human-migration", title: "மானிடப் பயணம்", author: "ஏற்காடு இளங்கோ", color: "#6f5b4b", ink: "#fffaf0", symbol: "◈", category: "Science & Mathematics", path: "science-mathematics/human_migration.epub", language: "ta" },
  { id: "book-ta-space-travels", title: "அண்டவெளிப் பயணங்கள்", author: "சி. ஜெயபாரதன்", color: "#4f6480", ink: "#fffaf0", symbol: "✦", category: "Science & Mathematics", path: "science-mathematics/space_travels.epub", language: "ta" },
  { id: "book-ta-women-in-space", title: "விண்வெளியில் பெண்கள்", author: "ஏற்காடு இளங்கோ", color: "#7a6048", ink: "#fffaf0", symbol: "♧", category: "Science & Mathematics", path: "science-mathematics/women_in_space.epub", language: "ta" },
  { id: "book-ta-ariviyal-kathir-2", title: "அறிவியல் கதிர் – 2", author: "தீக்கதிர்", color: "#5f6d46", ink: "#fffaf0", symbol: "☼", category: "Science & Mathematics", path: "science-mathematics/ariviyal_kathir_2.epub", language: "ta" },
  { id: "book-ta-state-trees-of-india", title: "இந்திய மாநில மரங்கள்", author: "ஏற்காடு இளங்கோ", color: "#70586f", ink: "#fffaf0", symbol: "⌘", category: "Science & Mathematics", path: "science-mathematics/state_trees_of_india.epub", language: "ta" },
  { id: "book-ta-ariviyal-kathir", title: "அறிவியல் கதிர்", author: "தீக்கதிர்", color: "#486c72", ink: "#fffaf0", symbol: "◇", category: "Science & Mathematics", path: "science-mathematics/ariviyal_kathir.epub", language: "ta" },
  { id: "book-ta-ulagam-pirantha-kadhai", title: "உலகம் பிறந்த கதை", author: "சக்திதாசன் சுப்பிரமணியன்", color: "#76565a", ink: "#fffaf0", symbol: "❖", category: "Science & Mathematics", path: "science-mathematics/ulagam_pirantha_kadhai.epub", language: "ta" },
  { id: "book-ta-weird-species", title: "விநோதமான உயிரினங்கள்", author: "ஏற்காடு இளங்கோ", color: "#466b5b", ink: "#fffaf0", symbol: "❧", category: "Science & Mathematics", path: "science-mathematics/weird_species.epub", language: "ta" },
  { id: "book-ta-indian-ocean", title: "இந்தியப் பெருங்கடல்", author: "பேரா. அ.கி.மூர்த்தி", color: "#6f5b4b", ink: "#fffaf0", symbol: "◈", category: "Science & Mathematics", path: "science-mathematics/indian_ocean.epub", language: "ta" },
  { id: "book-ta-athisaya-thavarangal", title: "அதிசயத் தாவரங்கள்", author: "ஏற்காடு இளங்கோ", color: "#4f6480", ink: "#fffaf0", symbol: "✦", category: "Science & Mathematics", path: "science-mathematics/athisaya_thavarangal.epub", language: "ta" },
  { id: "book-ta-arctic-ocean", title: "ஆர்க்டிக் பெருங்கடல் – அறிவியல் – அ. கி. மூர்த்தி", author: "பேரா. அ.கி.மூர்த்தி", color: "#7a6048", ink: "#fffaf0", symbol: "♧", category: "Science & Mathematics", path: "science-mathematics/arctic_ocean.epub", language: "ta" },
  { id: "book-ta-vignana-mutti-mothal", title: "விஞ்ஞான முட்டி மோதல்", author: "ரவி நடராஜன்", color: "#70586f", ink: "#fffaf0", symbol: "⌘", category: "Science & Mathematics", path: "science-mathematics/vignana-mutti-mothal.epub", language: "ta" },
  { id: "book-ta-snow-man-otzi", title: "பனிமனிதன் ஓட்சி", author: "ஏற்காடு இளங்கோ", color: "#486c72", ink: "#fffaf0", symbol: "◇", category: "Science & Mathematics", path: "science-mathematics/snow-man-otzi.epub", language: "ta" },
  { id: "book-ta-manufacturing-metrology", title: "உற்பத்தி அளவையியல்", author: "முனைவர் ப.அர. நக்கீரன்", color: "#76565a", ink: "#fffaf0", symbol: "❖", category: "Science & Mathematics", path: "science-mathematics/manufacturing-metrology.epub", language: "ta" },
  { id: "book-ta-vinveli-payanam", title: "விண்வெளிப் பயணம்", author: "ஏற்காடு இளங்கோ", color: "#466b5b", ink: "#fffaf0", symbol: "❧", category: "Science & Mathematics", path: "science-mathematics/vinveli-payanam.epub", language: "ta" },
  { id: "book-ta-one-bucket-oxygen", title: "ஒரு வாளி ஆக்சிஜன்", author: "வினையூக்கி", color: "#6f5b4b", ink: "#fffaf0", symbol: "◈", category: "Science & Mathematics", path: "science-mathematics/one-bucket-oxygen.epub", language: "ta" },
  { id: "book-ta-3d-printing-in-tamil", title: "எளிய தமிழில் 3D Printing", author: "இரா. அசோகன்", color: "#7a6048", ink: "#fffaf0", symbol: "♧", category: "Engineering & Technology", path: "engineering-technology/3d_printing_in_tamil.epub", language: "ta" },
  { id: "book-ta-cad-cam-cae", title: "எளிய தமிழில் CAD/CAM/CAE", author: "இரா. அசோகன்", color: "#5f6d46", ink: "#fffaf0", symbol: "☼", category: "Engineering & Technology", path: "engineering-technology/cad_cam_cae.epub", language: "ta" },
  { id: "book-ta-robotics", title: "எளிய தமிழில் Robotics", author: "இரா. அசோகன்", color: "#76565a", ink: "#fffaf0", symbol: "❖", category: "Engineering & Technology", path: "engineering-technology/robotics.epub", language: "ta" },
  { id: "book-ta-cnc", title: "எளிய தமிழில் CNC", author: "இரா. அசோகன்", color: "#466b5b", ink: "#fffaf0", symbol: "❧", category: "Engineering & Technology", path: "engineering-technology/cnc.epub", language: "ta" },
  { id: "book-ta-pallikku-veliye-vaanam", title: "பள்ளிக்கு வெளியே வானம்", author: "Free Tamil Ebooks contributors", color: "#4f6480", ink: "#fffaf0", symbol: "✦", category: "Education", path: "education/pallikku-veliye-vaanam.epub", language: "ta" },
  { id: "book-ta-nenjai-allum-thanjai", title: "நெஞ்சை அள்ளும் தஞ்சை", author: "செ.இராசு எம்‌.ஏ.,", color: "#7a6048", ink: "#fffaf0", symbol: "♧", category: "History", path: "history/nenjai_allum_thanjai.epub", language: "ta" },
  { id: "book-ta-oviya-paavai", title: "ஓவியப்பாவை", author: "டாக்டர். இரா.நாகசாமி", color: "#5f6d46", ink: "#fffaf0", symbol: "☼", category: "History", path: "history/oviya_paavai.epub", language: "ta" },
  { id: "book-ta-gangai-konda-cholapuram", title: "கங்கைகொண்ட சோழபுரம்", author: "டாக்டர். இரா.நாகசாமி", color: "#70586f", ink: "#fffaf0", symbol: "⌘", category: "History", path: "history/gangai_konda_cholapuram.epub", language: "ta" },
  { id: "book-ta-bommai-pazhaya-bommai", title: "பொம்மை பழய பொம்மை", author: "இரா.நாகசாமி", color: "#486c72", ink: "#fffaf0", symbol: "◇", category: "History", path: "history/bommai_pazhaya_bommai.epub", language: "ta" },
  { id: "book-ta-kallum-sollum", title: "கல்லும் சொல்லும்", author: "டாக்டர். இரா.நாகசாமி", color: "#76565a", ink: "#fffaf0", symbol: "❖", category: "History", path: "history/kallum_sollum.epub", language: "ta" },
  { id: "book-ta-ippadikku-kaalam", title: "இப்படிக்கு காலம்", author: "புதிய தலைமுறை", color: "#466b5b", ink: "#fffaf0", symbol: "❧", category: "History", path: "history/ippadikku_kaalam.epub", language: "ta" },
  { id: "book-ta-ayotheedasar-research", title: "க.அயோத்திதாசர் ஆய்வுகள்", author: "ராஜ் கௌதமன்", color: "#6f5b4b", ink: "#fffaf0", symbol: "◈", category: "History", path: "history/ayotheedasar_research.epub", language: "ta" },
  { id: "book-ta-kadal-veeran-columbus", title: "கடல்வீரன் கொலம்பஸ்", author: "பாவலர் நாரா. நாச்சியப்பன்", color: "#4f6480", ink: "#fffaf0", symbol: "✦", category: "History", path: "history/kadal_veeran_columbus.epub", language: "ta" },
  { id: "book-ta-thirikonamalaiyil-chola", title: "திருகோணமலையில் சோழர்", author: "தம்பலகாமம். த. ஜீவராஜ்", color: "#7a6048", ink: "#fffaf0", symbol: "♧", category: "History", path: "history/thirikonamalaiyil_chola.epub", language: "ta" },
  { id: "book-ta-keezhadi", title: "கீழடி – வைகை நதிக்கரையில் சங்க கால நகர நாகரிகம்", author: "தமிழ் நாடு அரசு தொல்லியல் துறை", color: "#5f6d46", ink: "#fffaf0", symbol: "☼", category: "History", path: "history/keezhadi.epub", language: "ta" },
  { id: "book-ta-kalingam-kanda-kaavalar", title: "கலிங்கம் கண்ட காவலர்", author: "புலவர் கா.கோவிந்தன்", color: "#70586f", ink: "#fffaf0", symbol: "⌘", category: "History", path: "history/kalingam_kanda_kaavalar.epub", language: "ta" },
  { id: "book-ta-samanamum-tamilum", title: "சமணமும் தமிழும்", author: "மயிலை சீனி. வேங்கடசாமி", color: "#486c72", ink: "#fffaf0", symbol: "◇", category: "History", path: "history/samanamum_tamilum.epub", language: "ta" },
  { id: "book-ta-cheran-senguttuvan", title: "சேரன் செங்குட்டுவன் – வரலாறு – மு. இராகவ ஐயங்கார்", author: "மு. இராகவ ஐயங்கார்", color: "#76565a", ink: "#fffaf0", symbol: "❖", category: "History", path: "history/cheran_senguttuvan.epub", language: "ta" },
  { id: "book-ta-tamilvalarthanagarangal", title: "தமிழ் வளர்த்த நகரங்கள் – வரலாறு – அ க நவநீத கிருட்டிணன்", author: "அ க நவநீத கிருட்டிணன்", color: "#466b5b", ink: "#fffaf0", symbol: "❧", category: "History", path: "history/tamilvalarthanagarangal.epub", language: "ta" },
  { id: "book-ta-kadavul-vazhibattu-varalaru", title: "கடவுள் வழிபாட்டு வரலாறு – வரலாறு – பேரா. சுந்தரசண்முகனார்", author: "பேரா. சுந்தரசண்முகனார்", color: "#6f5b4b", ink: "#fffaf0", symbol: "◈", category: "History", path: "history/kadavul_vazhibattu_varalaru.epub", language: "ta" },
  { id: "book-ta-cholar-varalaru", title: "சோழர் வரலாறு – வரலாறு – மா. இராசமாணிக்கனார்", author: "மா.இராசமாணிக்கனார்", color: "#4f6480", ink: "#fffaf0", symbol: "✦", category: "History", path: "history/cholar_varalaru.epub", language: "ta" },
  { id: "book-ta-tamil-mozhiyin-varalaru", title: "தமிழ்மொழியின் வரலாறு – வரலாறு – பரிதிமாற்கலைஞர்", author: "பரிதிமாற்கலைஞர்", color: "#7a6048", ink: "#fffaf0", symbol: "♧", category: "History", path: "history/tamil_mozhiyin_varalaru.epub", language: "ta" },
  { id: "book-ta-karikal-valavan", title: "கரிகால் வளவன் – வரலாறு – கி. வா. ஜகந்நாதன்", author: "கி. வா. ஜகந்நாதன்", color: "#5f6d46", ink: "#fffaf0", symbol: "☼", category: "History", path: "history/karikal_valavan.epub", language: "ta" },
  { id: "book-ta-kakan", title: "தியாக சீலர் கக்கன்", author: "இளசை சுந்தரம்", color: "#70586f", ink: "#fffaf0", symbol: "⌘", category: "History", path: "history/kakan.epub", language: "ta" },
  { id: "book-ta-gandhi-punnaigikkirar", title: "காந்தி புன்னகைக்கிறார்", author: "Free Tamil Ebooks contributors", color: "#486c72", ink: "#fffaf0", symbol: "◇", category: "History", path: "history/gandhi-punnaigikkirar.epub", language: "ta" },
  { id: "book-ta-ramana-maharishi", title: "ரமண மகரிஷி", author: "என். வி. கலைமணி", color: "#76565a", ink: "#fffaf0", symbol: "❖", category: "Biography", path: "biography/ramana_maharishi.epub", language: "ta" },
  { id: "book-ta-mahan-guru-nanak", title: "மகான் குரு நானக்", author: "என். வி. கலைமணி", color: "#466b5b", ink: "#fffaf0", symbol: "❧", category: "Biography", path: "biography/mahan_guru_nanak.epub", language: "ta" },
  { id: "book-ta-geetha-kalyaname-vaibogame", title: "கீதா கல்யாணமே வைபோகமே!", author: "கீதா சாம்பசிவம்", color: "#6f5b4b", ink: "#fffaf0", symbol: "◈", category: "Biography", path: "biography/geetha_kalyaname_vaibogame.epub", language: "ta" },
  { id: "book-ta-enadhu-nadaka-valkai", title: "எனது நாடக வாழ்க்கை – வாழ்க்கை வரலாறு – அவ்வை தி. க. சண்முகம்", author: "அவ்வை தி. க. சண்முகம்", color: "#4f6480", ink: "#fffaf0", symbol: "✦", category: "Biography", path: "biography/enadhu_nadaka_valkai.epub", language: "ta" },
  { id: "book-ta-nabikalnayagam", title: "நபிகள் நாயகம் – வாழ்க்கை வரலாறு – கி. ஆ. பெ. விசுவநாதம்", author: "கி. ஆ. பெ. விசுவநாதம்", color: "#7a6048", ink: "#fffaf0", symbol: "♧", category: "Biography", path: "biography/nabikalnayagam.epub", language: "ta" },
  { id: "book-ta-en-sariththiram", title: "என் சரித்திரம்", author: "உ.வே.சாமிநாதையர்", color: "#5f6d46", ink: "#fffaf0", symbol: "☼", category: "Biography", path: "biography/en_sariththiram.epub", language: "ta" },
  { id: "book-ta-en-paarvaiyil-kalaignar", title: "என் பார்வையில் கலைஞர்", author: "சு. சமுத்திரம்", color: "#70586f", ink: "#fffaf0", symbol: "⌘", category: "Biography", path: "biography/en_paarvaiyil_kalaignar.epub", language: "ta" },
  { id: "book-ta-sindhanadhi", title: "சிந்தா நதி (நினைவலைகள்)", author: "லா. ச. ராமாமிருதம்", color: "#486c72", ink: "#fffaf0", symbol: "◇", category: "Biography", path: "biography/sindhanadhi.epub", language: "ta" },
  { id: "book-ta-sekkizhar", title: "சேக்கிழார் – வாழ்க்கை வரலாறு – டாக்டர் மா இராசமாணிக்கனார்", author: "மா.இராசமாணிக்கனார்", color: "#76565a", ink: "#fffaf0", symbol: "❖", category: "Biography", path: "biography/sekkizhar.epub", language: "ta" },
  { id: "book-ta-muneru-munetru-biography-ncmohandos", title: "முன்னேறு!முன்னேற்று!! – தனலட்சுமி சீனிவாசன் வாழ்க்கை வரலாறு – என் சி மோகன்தாஸ்", author: "என்.சி.மோகன்தாஸ்", color: "#466b5b", ink: "#fffaf0", symbol: "❧", category: "Biography", path: "biography/muneru-munetru-biography-ncmohandos.epub", language: "ta" },
  { id: "book-ta-kai-kodutha-karigaiyar", title: "கை கொடுத்த காரிகையர்", author: "Free Tamil Ebooks contributors", color: "#6f5b4b", ink: "#fffaf0", symbol: "◈", category: "Biography", path: "biography/kai-kodutha-karigaiyar.epub", language: "ta" },
  { id: "book-ta-ippadikku-naan", title: "இப்படிக்கு நான் (வாழ்க்கை வரலாறு)", author: "Free Tamil Ebooks contributors", color: "#4f6480", ink: "#fffaf0", symbol: "✦", category: "Biography", path: "biography/ippadikku-naan.epub", language: "ta" },
  { id: "book-ta-che-guevara", title: "சேகுவேரா", author: "Free Tamil Ebooks contributors", color: "#7a6048", ink: "#fffaf0", symbol: "♧", category: "Biography", path: "biography/che-guevara.epub", language: "ta" },
  { id: "book-ta-dheerkadharisi", title: "தீர்க்கதரிசி", author: "கலீல் ஜிப்ரான்", color: "#5f6d46", ink: "#fffaf0", symbol: "☼", category: "Philosophy & Psychology", path: "philosophy-psychology/dheerkadharisi.epub", language: "ta" },
  { id: "book-ta-the-shining-gateway", title: "நேர்வழியின் சீரிய ஒளி", author: "ஜேம்ஸ் ஆலன்", color: "#70586f", ink: "#fffaf0", symbol: "⌘", category: "Philosophy & Psychology", path: "philosophy-psychology/the_shining_gateway.epub", language: "ta" },
  { id: "book-ta-life-triumphant", title: "வெற்றிகரமான வாழ்வு", author: "ஜேம்ஸ் ஆலன்", color: "#486c72", ink: "#fffaf0", symbol: "◇", category: "Philosophy & Psychology", path: "philosophy-psychology/life_triumphant.epub", language: "ta" },
  { id: "book-ta-vaazhkai-leo-tolstoy", title: "வாழ்க்கை", author: "லியோ டால்ஸ்டாய்", color: "#76565a", ink: "#fffaf0", symbol: "❖", category: "Philosophy & Psychology", path: "philosophy-psychology/vaazhkai_leo_tolstoy.epub", language: "ta" },
  { id: "book-ta-manampolavalvu", title: "மனம் போல வாழ்வு", author: "ஜேம்ஸ் ஆலன்", color: "#466b5b", ink: "#fffaf0", symbol: "❧", category: "Philosophy & Psychology", path: "philosophy-psychology/manampolavalvu.epub", language: "ta" },
  { id: "book-ta-makkal-sattam-1", title: "﻿மக்கள் சட்டம் – 1", author: "மக்கள் சட்டம்", color: "#5f6d46", ink: "#fffaf0", symbol: "☼", category: "Law", path: "law/makkal_sattam_1.epub", language: "ta" },
  { id: "book-ta-eliyorkkaana-sattangal", title: "எளியோருக்கான சட்டங்கள்", author: "ராசா. துரியோதனன்", color: "#70586f", ink: "#fffaf0", symbol: "⌘", category: "Law", path: "law/eliyorkkaana_sattangal.epub", language: "ta" },
  { id: "book-ta-neethiyaithedi", title: "நீதியைத் தேடி", author: "வாரன்ட் பாலா", color: "#486c72", ink: "#fffaf0", symbol: "◇", category: "Law", path: "law/neethiyaithedi.epub", language: "ta" },
  { id: "book-ta-nalam", title: "நலம்", author: "தீக்கதிர்", color: "#76565a", ink: "#fffaf0", symbol: "❖", category: "Health", path: "health/nalam.epub", language: "ta" },
  { id: "book-ta-guide-to-suga-prasavam", title: "சுக பிரசவ சுலப வழிகாட்டி", author: "அ.மெய்யப்பன்", color: "#466b5b", ink: "#fffaf0", symbol: "❧", category: "Health", path: "health/guide-to-suga-prasavam.epub", language: "ta" },
  { id: "book-ta-selva-kalanjiyame", title: "செல்வக் களஞ்சியமே – குழந்தை வளர்ப்பு அனுபவத் தொடர் – ரஞ்சனி நாராயணன்", author: "ரஞ்சனி நாராயணன்", color: "#6f5b4b", ink: "#fffaf0", symbol: "◈", category: "Health", path: "health/selva-kalanjiyame.epub", language: "ta" },
  { id: "book-ta-yogasanam", title: "யோகாசனம்", author: "Free Tamil Ebooks contributors", color: "#4f6480", ink: "#fffaf0", symbol: "✦", category: "Health", path: "health/yogasanam.epub", language: "ta" },
  { id: "book-ta-unavum-udalnalamum", title: "உணவும் உடல்நலமும்", author: "Free Tamil Ebooks contributors", color: "#7a6048", ink: "#fffaf0", symbol: "♧", category: "Health", path: "health/unavum-udalnalamum.epub", language: "ta" },
  { id: "book-ta-akazh-1", title: "அகழ்", author: "அகழ்", color: "#5f6d46", ink: "#fffaf0", symbol: "☼", category: "Literature", path: "literature/akazh_1.epub", language: "ta" },
  { id: "book-ta-thirukural-articles", title: "திருக்குறள் கட்டுரைகள்", author: "கி. ஆ. பெ. விசுவநாதம்", color: "#70586f", ink: "#fffaf0", symbol: "⌘", category: "Literature", path: "literature/thirukural_articles.epub", language: "ta" },
  { id: "book-ta-silambin-kathai", title: "சிலம்பின் கதை – இலக்கியம் – ரா. சீனிவாசன்", author: "ரா. சீனிவாசன்", color: "#76565a", ink: "#fffaf0", symbol: "❖", category: "Literature", path: "literature/silambin_kathai.epub", language: "ta" },
  { id: "book-ta-silambu-neri", title: "சிலம்பு நெறி", author: "குன்றக்குடி அடிகளார்", color: "#466b5b", ink: "#fffaf0", symbol: "❧", category: "Literature", path: "literature/silambu_neri.epub", language: "ta" },
  { id: "book-ta-ilakiyathin-ethirigal", title: "இலக்கியத்தின் எதிரிகள்", author: "ம.பொ. சிவஞானம்", color: "#6f5b4b", ink: "#fffaf0", symbol: "◈", category: "Literature", path: "literature/ilakiyathin_ethirigal.epub", language: "ta" },
  { id: "book-ta-kannit-tamizh", title: "கன்னித்தமிழ்", author: "கி. வா. ஜகந்நாதன்", color: "#4f6480", ink: "#fffaf0", symbol: "✦", category: "Literature", path: "literature/kannit_tamizh.epub", language: "ta" },
  { id: "book-ta-ezhu-peru-vallalgal", title: "எழு பெரு வள்ளல்கள் – சங்க இலக்கியம் – கி.வா.ஜகந்நாதன்", author: "கி. வா. ஜகந்நாதன்", color: "#7a6048", ink: "#fffaf0", symbol: "♧", category: "Literature", path: "literature/ezhu_peru_vallalgal.epub", language: "ta" },
  { id: "book-ta-dont-miss-the-roots", title: "வேர்களை இழக்காதீர்", author: "பெ. கோபாலன்", color: "#5f6d46", ink: "#fffaf0", symbol: "☼", category: "Literature", path: "literature/dont-miss-the-roots.epub", language: "ta" },
  { id: "book-ta-gods-of-kongu-land", title: "கொங்கு மண்ணின் சாமிகள்", author: "இரா.முத்துசாமி", color: "#70586f", ink: "#fffaf0", symbol: "⌘", category: "Literature", path: "literature/gods-of-kongu-land.epub", language: "ta" },
  { id: "book-ta-mullai-pattu", title: "முல்லைப்பாட்டு – செங்கைப் பொதுவன் விளக்கம்", author: "செங்கைப் பொதுவன்", color: "#486c72", ink: "#fffaf0", symbol: "◇", category: "Literature", path: "literature/mullai-pattu.epub", language: "ta" },
  { id: "book-ta-kurinji-pattu", title: "குறிஞ்சிப்பாட்டு", author: "செங்கைப் பொதுவன்", color: "#76565a", ink: "#fffaf0", symbol: "❖", category: "Literature", path: "literature/kurinji-pattu.epub", language: "ta" },
  { id: "book-ta-tamilamagazineissue2", title: "தமிழ் – மின்னிதழ் 2", author: "சி. சரவணகார்த்திகேயன் / தமிழ் - மின்னதழ்", color: "#466b5b", ink: "#fffaf0", symbol: "❧", category: "Literature", path: "literature/tamilamagazineissue2.epub", language: "ta" },
  { id: "book-ta-iniyavai-40", title: "இனியவை நாற்பது", author: "Free Tamil Ebooks contributors", color: "#6f5b4b", ink: "#fffaf0", symbol: "◈", category: "Literature", path: "literature/iniyavai-40.epub", language: "ta" },
  { id: "book-ta-devan-100", title: "தேவன் நூறு", author: "திவாகர்", color: "#4f6480", ink: "#fffaf0", symbol: "✦", category: "Literature", path: "literature/devan-100.epub", language: "ta" },
  { id: "book-ta-kalki-short-stories-collection-deiva-yaanai", title: "﻿தெய்வயானை – சிறுகதைகள் – கல்கி", author: "கல்கி", color: "#7a6048", ink: "#fffaf0", symbol: "♧", category: "Short Stories", path: "short-stories/kalki-short-stories-collection-deiva-yaanai.epub", language: "ta" },
  { id: "book-ta-ezhu", title: "எழு", author: "காமேஷ்", color: "#5f6d46", ink: "#fffaf0", symbol: "☼", category: "Short Stories", path: "short-stories/ezhu.epub", language: "ta" },
  { id: "book-ta-kaalam-maraitha-makkal", title: "காலம் மறைத்த மக்கள்", author: "சு.சோமு", color: "#70586f", ink: "#fffaf0", symbol: "⌘", category: "Short Stories", path: "short-stories/kaalam_maraitha_makkal.epub", language: "ta" },
  { id: "book-ta-avarin-iruthi-vanakkam", title: "அவரின் இறுதி வணக்கம்", author: "சு.சோமு / ஷெர்லாக் ஹோம்ஸ்", color: "#486c72", ink: "#fffaf0", symbol: "◇", category: "Short Stories", path: "short-stories/avarin_iruthi_vanakkam.epub", language: "ta" },
  { id: "book-ta-mysterious-box", title: "அட்டைப் பெட்டி மர்மம்", author: "சு.சோமு / ஷெர்லாக் ஹோம்ஸ்", color: "#76565a", ink: "#fffaf0", symbol: "❖", category: "Short Stories", path: "short-stories/mysterious_box.epub", language: "ta" },
  { id: "book-ta-oru-sathiyathin-azhugai", title: "ஒரு சாத்தியத்தின் அழுகை", author: "சு. சமுத்திரம்", color: "#466b5b", ink: "#fffaf0", symbol: "❧", category: "Short Stories", path: "short-stories/oru_sathiyathin_azhugai.epub", language: "ta" },
  { id: "book-ta-etti-marakkaadu", title: "எட்டி மரக்காடு", author: "அன்பழகன்ஜி", color: "#6f5b4b", ink: "#fffaf0", symbol: "◈", category: "Short Stories", path: "short-stories/etti_marakkaadu.epub", language: "ta" },
  { id: "book-ta-vilai-nilam", title: "விளை நிலம்", author: "தீக்கதிர்", color: "#4f6480", ink: "#fffaf0", symbol: "✦", category: "Short Stories", path: "short-stories/vilai_nilam.epub", language: "ta" },
  { id: "book-ta-one-minute-stories", title: "ஒரு நிமிடக் கதைகள்", author: "வரத இராஜமாணிக்கம்", color: "#7a6048", ink: "#fffaf0", symbol: "♧", category: "Short Stories", path: "short-stories/one_minute_stories.epub", language: "ta" },
  { id: "book-ta-arambai", title: "அரம்பை", author: "ஷோபாசக்தி", color: "#5f6d46", ink: "#fffaf0", symbol: "☼", category: "Short Stories", path: "short-stories/arambai.epub", language: "ta" },
  { id: "book-ta-thooku-thandanai", title: "தூக்குத் தண்டனை", author: "கல்கி", color: "#70586f", ink: "#fffaf0", symbol: "⌘", category: "Short Stories", path: "short-stories/thooku_thandanai.epub", language: "ta" },
  { id: "book-ta-kaariruril-oru-minnal", title: "காரிருளில் ஒரு மின்னல்", author: "கல்கி", color: "#486c72", ink: "#fffaf0", symbol: "◇", category: "Short Stories", path: "short-stories/kaariruril_oru_minnal.epub", language: "ta" },
  { id: "book-ta-thanjai-sirukadhaigal", title: "தஞ்சைச் சிறுகதைகள்", author: "சோலை சுந்தர பெருமாள்", color: "#76565a", ink: "#fffaf0", symbol: "❖", category: "Short Stories", path: "short-stories/thanjai_sirukadhaigal.epub", language: "ta" },
  { id: "book-ta-komalattinkopam", title: "கோமளத்தின் கோபம்", author: "அறிஞர் அண்ணா", color: "#466b5b", ink: "#fffaf0", symbol: "❧", category: "Short Stories", path: "short-stories/komalattinkopam.epub", language: "ta" },
  { id: "book-ta-kathai-kothu", title: "கதைக் கொத்து", author: "சி. சுப்ரமணிய பாரதியார்", color: "#6f5b4b", ink: "#fffaf0", symbol: "◈", category: "Short Stories", path: "short-stories/kathai_kothu.epub", language: "ta" },
  { id: "book-ta-suzhal", title: "சுழல்", author: "களந்தை பீர்முகமது", color: "#4f6480", ink: "#fffaf0", symbol: "✦", category: "Short Stories", path: "short-stories/suzhal.epub", language: "ta" },
  { id: "book-ta-netchi", title: "நீட்சி", author: "பா ரவி", color: "#7a6048", ink: "#fffaf0", symbol: "♧", category: "Short Stories", path: "short-stories/netchi.epub", language: "ta" },
  { id: "book-ta-thinnai-kadhaigal", title: "திண்ணைக் கதைகள்", author: "சிறகு இரவிச்சந்திரன்", color: "#5f6d46", ink: "#fffaf0", symbol: "☼", category: "Short Stories", path: "short-stories/thinnai_kadhaigal.epub", language: "ta" },
  { id: "book-ta-arivu-kadhaigal", title: "அறிவுக் கதைகள்", author: "கி. ஆ. பெ. விசுவநாதம்", color: "#486c72", ink: "#fffaf0", symbol: "◇", category: "Short Stories", path: "short-stories/arivu_kadhaigal.epub", language: "ta" },
  { id: "book-ta-vaazkkai-vazvatharke", title: "வாழ்க்கை வாழ்வதற்கே", author: "என்.ஸ்ரீதரன்", color: "#76565a", ink: "#fffaf0", symbol: "❖", category: "Short Stories", path: "short-stories/vaazkkai_vazvatharke.epub", language: "ta" },
  { id: "book-ta-nadika-piranthaval", title: "நடிக்கப் பிறந்தவள் – சிறுகதை – நிர்மலா ராகவன்", author: "நிர்மலா ராகவன்", color: "#466b5b", ink: "#fffaf0", symbol: "❧", category: "Short Stories", path: "short-stories/nadika-piranthaval.epub", language: "ta" },
  { id: "book-ta-kurinji-malar", title: "குறிஞ்சி மலர்", author: "நா. பார்த்தசாரதி", color: "#6f5b4b", ink: "#fffaf0", symbol: "◈", category: "Novels", path: "novels/kurinji_malar.epub", language: "ta" },
  { id: "book-ta-parimala-kesavan", title: "பரிமள கேசவன்", author: "வை. மு. கோதைநாயகி அம்மாள்", color: "#7a6048", ink: "#fffaf0", symbol: "♧", category: "Novels", path: "novels/parimala_kesavan.epub", language: "ta" },
  { id: "book-ta-kalam-marantha-idam", title: "காலம் மறந்த இடம்", author: "சு.சோமு", color: "#5f6d46", ink: "#fffaf0", symbol: "☼", category: "Novels", path: "novels/kalam_marantha_idam.epub", language: "ta" },
  { id: "book-ta-kodugalum-kolangalum", title: "கோடுகளும் கோலங்களும்", author: "ராஜம் கிருஷ்ணன்", color: "#70586f", ink: "#fffaf0", symbol: "⌘", category: "Novels", path: "novels/kodugalum_kolangalum.epub", language: "ta" },
  { id: "book-ta-alai-oosai-1-2", title: "அலை ஓசை – 1 மற்றும் 2", author: "கல்கி", color: "#486c72", ink: "#fffaf0", symbol: "◇", category: "Novels", path: "novels/alai_oosai_1_2.epub", language: "ta" },
  { id: "book-ta-sutram-soozha", title: "சுற்றம் சூழ", author: "லாவண்யா ஸ்ரீராம்", color: "#76565a", ink: "#fffaf0", symbol: "❖", category: "Novels", path: "novels/sutram_soozha.epub", language: "ta" },
  { id: "book-ta-mani-pallavam-2", title: "மணி பல்லவம் 2", author: "நா. பார்த்தசாரதி", color: "#466b5b", ink: "#fffaf0", symbol: "❧", category: "Novels", path: "novels/mani_pallavam_2.epub", language: "ta" },
  { id: "book-ta-mani-pallavam-1", title: "மணி பல்லவம் 1", author: "நா. பார்த்தசாரதி", color: "#6f5b4b", ink: "#fffaf0", symbol: "◈", category: "Novels", path: "novels/mani_pallavam_1.epub", language: "ta" },
  { id: "book-ta-thaai", title: "தாய்", author: "மாக்ஸிம் கார்க்கி", color: "#4f6480", ink: "#fffaf0", symbol: "✦", category: "Novels", path: "novels/thaai.epub", language: "ta" },
  { id: "book-ta-romantic-kutram", title: "ரொமான்டிக் குற்றம்", author: "அ.இம்ரான் ஹக்", color: "#7a6048", ink: "#fffaf0", symbol: "♧", category: "Novels", path: "novels/romantic_kutram.epub", language: "ta" },
  { id: "book-en-l-frank-baum_the-wonderful-wizard-of-oz", title: "The Wonderful Wizard of Oz", author: "L. Frank Baum", color: "#7a6048", ink: "#fffaf0", symbol: "♧", category: "Children & Fairy Tales", path: "children-fairy-tales/l-frank-baum_the-wonderful-wizard-of-oz.epub", language: "en" },
  { id: "book-en-kenneth-grahame_the-wind-in-the-willows", title: "The Wind in the Willows", author: "Kenneth Grahame", color: "#5f6d46", ink: "#fffaf0", symbol: "☼", category: "Children & Fairy Tales", path: "children-fairy-tales/kenneth-grahame_the-wind-in-the-willows.epub", language: "en" },
  { id: "book-en-louisa-may-alcott_little-women", title: "Little Women", author: "Louisa May Alcott", color: "#70586f", ink: "#fffaf0", symbol: "⌘", category: "Children & Fairy Tales", path: "children-fairy-tales/louisa-may-alcott_little-women.epub", language: "en" },
  { id: "book-en-anna-sewell_black-beauty", title: "Black Beauty", author: "Anna Sewell", color: "#486c72", ink: "#fffaf0", symbol: "◇", category: "Children & Fairy Tales", path: "children-fairy-tales/anna-sewell_black-beauty.epub", language: "en" },
  { id: "book-en-johanna-spyri_heidi_elisabeth-p-stork", title: "Heidi", author: "Johanna Spyri", color: "#76565a", ink: "#fffaf0", symbol: "❖", category: "Children & Fairy Tales", path: "children-fairy-tales/johanna-spyri_heidi_elisabeth-p-stork.epub", language: "en" },
  { id: "book-en-l-m-montgomery_anne-of-green-gables", title: "Anne of Green Gables", author: "L. M. Montgomery", color: "#466b5b", ink: "#fffaf0", symbol: "❧", category: "Children & Fairy Tales", path: "children-fairy-tales/l-m-montgomery_anne-of-green-gables.epub", language: "en" },
  { id: "book-en-rudyard-kipling_the-jungle-book", title: "The Jungle Book", author: "Rudyard Kipling", color: "#6f5b4b", ink: "#fffaf0", symbol: "◈", category: "Children & Fairy Tales", path: "children-fairy-tales/rudyard-kipling_the-jungle-book.epub", language: "en" },
  { id: "book-en-rudyard-kipling_just-so-stories", title: "Just So Stories", author: "Rudyard Kipling", color: "#4f6480", ink: "#fffaf0", symbol: "✦", category: "Children & Fairy Tales", path: "children-fairy-tales/rudyard-kipling_just-so-stories.epub", language: "en" },
  { id: "book-en-aesop_fables_v-s-vernon-jones", title: "Fables", author: "Aesop", color: "#7a6048", ink: "#fffaf0", symbol: "♧", category: "Children & Fairy Tales", path: "children-fairy-tales/aesop_fables_v-s-vernon-jones.epub", language: "en" },
  { id: "book-en-lewis-carroll_through-the-looking-glass_john-tenniel", title: "Through the Looking-Glass", author: "Lewis Carroll", color: "#5f6d46", ink: "#fffaf0", symbol: "☼", category: "Children & Fairy Tales", path: "children-fairy-tales/lewis-carroll_through-the-looking-glass_john-tenniel.epub", language: "en" },
  { id: "book-en-carlo-collodi_the-adventures-of-pinocchio", title: "The Adventures of Pinocchio", author: "Carlo Collodi", color: "#486c72", ink: "#fffaf0", symbol: "◇", category: "Children & Fairy Tales", path: "children-fairy-tales/carlo-collodi_the-adventures-of-pinocchio.epub", language: "en" },
  { id: "book-en-frances-hodgson-burnett_a-little-princess", title: "A Little Princess", author: "Frances Hodgson Burnett", color: "#76565a", ink: "#fffaf0", symbol: "❖", category: "Children & Fairy Tales", path: "children-fairy-tales/frances-hodgson-burnett_a-little-princess.epub", language: "en" },
  { id: "book-en-george-macdonald_the-princess-and-the-goblin", title: "The Princess and the Goblin", author: "George MacDonald", color: "#466b5b", ink: "#fffaf0", symbol: "❧", category: "Children & Fairy Tales", path: "children-fairy-tales/george-macdonald_the-princess-and-the-goblin.epub", language: "en" },
  { id: "book-en-mark-twain_the-prince-and-the-pauper", title: "The Prince and the Pauper", author: "Mark Twain", color: "#6f5b4b", ink: "#fffaf0", symbol: "◈", category: "Children & Fairy Tales", path: "children-fairy-tales/mark-twain_the-prince-and-the-pauper.epub", language: "en" },
  { id: "book-en-mary-shelley_frankenstein", title: "Frankenstein", author: "Mary Shelley", color: "#4f6480", ink: "#fffaf0", symbol: "✦", category: "Adventure & Literature", path: "adventure-literature/mary-shelley_frankenstein.epub", language: "en" },
  { id: "book-en-bram-stoker_dracula", title: "Dracula", author: "Bram Stoker", color: "#7a6048", ink: "#fffaf0", symbol: "♧", category: "Adventure & Literature", path: "adventure-literature/bram-stoker_dracula.epub", language: "en" },
  { id: "book-en-herman-melville_moby-dick", title: "Moby Dick", author: "Herman Melville", color: "#5f6d46", ink: "#fffaf0", symbol: "☼", category: "Adventure & Literature", path: "adventure-literature/herman-melville_moby-dick.epub", language: "en" },
  { id: "book-en-robert-louis-stevenson_treasure-island", title: "Treasure Island", author: "Robert Louis Stevenson", color: "#70586f", ink: "#fffaf0", symbol: "⌘", category: "Adventure & Literature", path: "adventure-literature/robert-louis-stevenson_treasure-island.epub", language: "en" },
  { id: "book-en-daniel-defoe_the-life-and-adventures-of-robinson-crusoe", title: "The Life and Adventures of Robinson Crusoe", author: "Daniel Defoe", color: "#486c72", ink: "#fffaf0", symbol: "◇", category: "Adventure & Literature", path: "adventure-literature/daniel-defoe_the-life-and-adventures-of-robinson-crusoe.epub", language: "en" },
  { id: "book-en-jonathan-swift_gullivers-travels", title: "Gulliver’s Travels", author: "Jonathan Swift", color: "#76565a", ink: "#fffaf0", symbol: "❖", category: "Adventure & Literature", path: "adventure-literature/jonathan-swift_gullivers-travels.epub", language: "en" },
  { id: "book-en-johann-david-wyss_the-swiss-family-robinson_mary-jane-godwin_william-godwin", title: "The Swiss Family Robinson", author: "Johann David Wyss", color: "#466b5b", ink: "#fffaf0", symbol: "❧", category: "Adventure & Literature", path: "adventure-literature/johann-david-wyss_the-swiss-family-robinson_mary-jane-godwin_william-godwin.epub", language: "en" },
  { id: "book-en-jack-london_the-call-of-the-wild", title: "The Call of the Wild", author: "Jack London", color: "#6f5b4b", ink: "#fffaf0", symbol: "◈", category: "Adventure & Literature", path: "adventure-literature/jack-london_the-call-of-the-wild.epub", language: "en" },
  { id: "book-en-jack-london_white-fang", title: "White Fang", author: "Jack London", color: "#4f6480", ink: "#fffaf0", symbol: "✦", category: "Adventure & Literature", path: "adventure-literature/jack-london_white-fang.epub", language: "en" },
  { id: "book-en-h-rider-haggard_king-solomons-mines", title: "King Solomon’s Mines", author: "H. Rider Haggard", color: "#7a6048", ink: "#fffaf0", symbol: "♧", category: "Adventure & Literature", path: "adventure-literature/h-rider-haggard_king-solomons-mines.epub", language: "en" },
  { id: "book-en-arthur-conan-doyle_the-lost-world", title: "The Lost World", author: "Arthur Conan Doyle", color: "#5f6d46", ink: "#fffaf0", symbol: "☼", category: "Adventure & Literature", path: "adventure-literature/arthur-conan-doyle_the-lost-world.epub", language: "en" },
  { id: "book-en-h-g-wells_the-time-machine", title: "The Time Machine", author: "H. G. Wells", color: "#70586f", ink: "#fffaf0", symbol: "⌘", category: "Adventure & Literature", path: "adventure-literature/h-g-wells_the-time-machine.epub", language: "en" },
  { id: "book-en-h-g-wells_the-war-of-the-worlds", title: "The War of the Worlds", author: "H. G. Wells", color: "#486c72", ink: "#fffaf0", symbol: "◇", category: "Adventure & Literature", path: "adventure-literature/h-g-wells_the-war-of-the-worlds.epub", language: "en" },
  { id: "book-en-h-g-wells_the-invisible-man", title: "The Invisible Man", author: "H. G. Wells", color: "#76565a", ink: "#fffaf0", symbol: "❖", category: "Adventure & Literature", path: "adventure-literature/h-g-wells_the-invisible-man.epub", language: "en" },
  { id: "book-en-h-g-wells_the-island-of-doctor-moreau", title: "The Island of Doctor Moreau", author: "H. G. Wells", color: "#466b5b", ink: "#fffaf0", symbol: "❧", category: "Adventure & Literature", path: "adventure-literature/h-g-wells_the-island-of-doctor-moreau.epub", language: "en" },
  { id: "book-en-arthur-conan-doyle_the-adventures-of-sherlock-holmes", title: "The Adventures of Sherlock Holmes", author: "Arthur Conan Doyle", color: "#6f5b4b", ink: "#fffaf0", symbol: "◈", category: "Adventure & Literature", path: "adventure-literature/arthur-conan-doyle_the-adventures-of-sherlock-holmes.epub", language: "en" },
  { id: "book-en-alexandre-dumas_the-count-of-monte-cristo_chapman-and-hall", title: "The Count of Monte Cristo", author: "Alexandre Dumas", color: "#4f6480", ink: "#fffaf0", symbol: "✦", category: "Adventure & Literature", path: "adventure-literature/alexandre-dumas_the-count-of-monte-cristo_chapman-and-hall.epub", language: "en" },
  { id: "book-en-alexandre-dumas_the-three-musketeers_william-robson", title: "The Three Musketeers", author: "Alexandre Dumas", color: "#7a6048", ink: "#fffaf0", symbol: "♧", category: "Adventure & Literature", path: "adventure-literature/alexandre-dumas_the-three-musketeers_william-robson.epub", language: "en" },
  { id: "book-en-jules-verne_around-the-world-in-eighty-days_george-makepeace-towle", title: "Around the World in Eighty Days", author: "Jules Verne", color: "#5f6d46", ink: "#fffaf0", symbol: "☼", category: "Adventure & Literature", path: "adventure-literature/jules-verne_around-the-world-in-eighty-days_george-makepeace-towle.epub", language: "en" },
  { id: "book-en-charles-dickens_great-expectations", title: "Great Expectations", author: "Charles Dickens", color: "#70586f", ink: "#fffaf0", symbol: "⌘", category: "Adventure & Literature", path: "adventure-literature/charles-dickens_great-expectations.epub", language: "en" },
  { id: "book-en-charles-dickens_a-tale-of-two-cities", title: "A Tale of Two Cities", author: "Charles Dickens", color: "#486c72", ink: "#fffaf0", symbol: "◇", category: "Adventure & Literature", path: "adventure-literature/charles-dickens_a-tale-of-two-cities.epub", language: "en" },
  { id: "book-en-charles-dickens_oliver-twist", title: "Oliver Twist", author: "Charles Dickens", color: "#76565a", ink: "#fffaf0", symbol: "❖", category: "Adventure & Literature", path: "adventure-literature/charles-dickens_oliver-twist.epub", language: "en" },
  { id: "book-en-charlotte-bronte_jane-eyre", title: "Jane Eyre", author: "Charlotte Brontë", color: "#466b5b", ink: "#fffaf0", symbol: "❧", category: "Adventure & Literature", path: "adventure-literature/charlotte-bronte_jane-eyre.epub", language: "en" },
  { id: "book-en-emily-bronte_wuthering-heights", title: "Wuthering Heights", author: "Emily Brontë", color: "#6f5b4b", ink: "#fffaf0", symbol: "◈", category: "Adventure & Literature", path: "adventure-literature/emily-bronte_wuthering-heights.epub", language: "en" },
  { id: "book-en-jane-austen_emma", title: "Emma", author: "Jane Austen", color: "#4f6480", ink: "#fffaf0", symbol: "✦", category: "Adventure & Literature", path: "adventure-literature/jane-austen_emma.epub", language: "en" },
  { id: "book-en-charles-darwin_the-origin-of-species", title: "The Origin of Species", author: "Charles Darwin", color: "#7a6048", ink: "#fffaf0", symbol: "♧", category: "Science & Mathematics", path: "science-mathematics/charles-darwin_the-origin-of-species.epub", language: "en" },
  { id: "book-en-charles-darwin_the-voyage-of-the-beagle", title: "The Voyage of the Beagle", author: "Charles Darwin", color: "#5f6d46", ink: "#fffaf0", symbol: "☼", category: "Science & Mathematics", path: "science-mathematics/charles-darwin_the-voyage-of-the-beagle.epub", language: "en" },
  { id: "book-en-edwin-a-abbott_flatland", title: "Flatland", author: "Edwin A. Abbott", color: "#70586f", ink: "#fffaf0", symbol: "⌘", category: "Science & Mathematics", path: "science-mathematics/edwin-a-abbott_flatland.epub", language: "en" },
  { id: "book-en-marcus-aurelius_meditations_george-long", title: "Meditations", author: "Marcus Aurelius", color: "#486c72", ink: "#fffaf0", symbol: "◇", category: "Philosophy & Psychology", path: "philosophy-psychology/marcus-aurelius_meditations_george-long.epub", language: "en" },
  { id: "book-en-aristotle_nicomachean-ethics_f-h-peters", title: "Nicomachean Ethics", author: "Aristotle", color: "#76565a", ink: "#fffaf0", symbol: "❖", category: "Philosophy & Psychology", path: "philosophy-psychology/aristotle_nicomachean-ethics_f-h-peters.epub", language: "en" },
  { id: "book-en-laozi_tao-te-ching_james-legge", title: "Tao Te Ching", author: "Laozi", color: "#466b5b", ink: "#fffaf0", symbol: "❧", category: "Philosophy & Psychology", path: "philosophy-psychology/laozi_tao-te-ching_james-legge.epub", language: "en" },
  { id: "book-en-friedrich-nietzsche_thus-spake-zarathustra_thomas-common", title: "Thus Spake Zarathustra", author: "Friedrich Nietzsche", color: "#6f5b4b", ink: "#fffaf0", symbol: "◈", category: "Philosophy & Psychology", path: "philosophy-psychology/friedrich-nietzsche_thus-spake-zarathustra_thomas-common.epub", language: "en" },
  { id: "book-en-friedrich-nietzsche_beyond-good-and-evil_helen-zimmern", title: "Beyond Good and Evil", author: "Friedrich Nietzsche", color: "#4f6480", ink: "#fffaf0", symbol: "✦", category: "Philosophy & Psychology", path: "philosophy-psychology/friedrich-nietzsche_beyond-good-and-evil_helen-zimmern.epub", language: "en" },
  { id: "book-en-epictetus_discourses_george-long", title: "Discourses", author: "Epictetus", color: "#7a6048", ink: "#fffaf0", symbol: "♧", category: "Philosophy & Psychology", path: "philosophy-psychology/epictetus_discourses_george-long.epub", language: "en" },
  { id: "book-en-gustave-le-bon_the-crowd_t-fisher-unwin-ltd", title: "The Crowd", author: "Gustave Le Bon", color: "#5f6d46", ink: "#fffaf0", symbol: "☼", category: "Philosophy & Psychology", path: "philosophy-psychology/gustave-le-bon_the-crowd_t-fisher-unwin-ltd.epub", language: "en" },
  { id: "book-en-niccolo-machiavelli_the-prince_w-k-marriott", title: "The Prince", author: "Niccolò Machiavelli", color: "#70586f", ink: "#fffaf0", symbol: "⌘", category: "Philosophy & Psychology", path: "philosophy-psychology/niccolo-machiavelli_the-prince_w-k-marriott.epub", language: "en" },
  { id: "book-en-herodotus_histories_g-c-macaulay", title: "Histories", author: "Herodotus", color: "#486c72", ink: "#fffaf0", symbol: "◇", category: "History", path: "history/herodotus_histories_g-c-macaulay.epub", language: "en" },
  { id: "book-en-thucydides_history-of-the-peloponnesian-war_richard-crawley", title: "History of the Peloponnesian War", author: "Thucydides", color: "#76565a", ink: "#fffaf0", symbol: "❖", category: "History", path: "history/thucydides_history-of-the-peloponnesian-war_richard-crawley.epub", language: "en" },
  { id: "book-en-benjamin-franklin_the-autobiography-of-benjamin-franklin", title: "The Autobiography of Benjamin Franklin", author: "Benjamin Franklin", color: "#466b5b", ink: "#fffaf0", symbol: "❧", category: "History", path: "history/benjamin-franklin_the-autobiography-of-benjamin-franklin.epub", language: "en" },
  { id: "book-en-frederick-douglass_narrative-of-the-life-of-frederick-douglass", title: "Narrative of the Life of Frederick Douglass", author: "Frederick Douglass", color: "#6f5b4b", ink: "#fffaf0", symbol: "◈", category: "History", path: "history/frederick-douglass_narrative-of-the-life-of-frederick-douglass.epub", language: "en" },
  { id: "book-en-booker-t-washington_up-from-slavery", title: "Up from Slavery", author: "Booker T. Washington", color: "#4f6480", ink: "#fffaf0", symbol: "✦", category: "History", path: "history/booker-t-washington_up-from-slavery.epub", language: "en" },
  { id: "book-en-w-e-b-du-bois_the-souls-of-black-folk", title: "The Souls of Black Folk", author: "W. E. B. Du Bois", color: "#7a6048", ink: "#fffaf0", symbol: "♧", category: "History", path: "history/w-e-b-du-bois_the-souls-of-black-folk.epub", language: "en" },
  { id: "book-en-thomas-paine_the-rights-of-man", title: "The Rights of Man", author: "Thomas Paine", color: "#5f6d46", ink: "#fffaf0", symbol: "☼", category: "History", path: "history/thomas-paine_the-rights-of-man.epub", language: "en" },
  { id: "book-en-p-t-barnum_the-art-of-money-getting", title: "The Art of Money Getting", author: "P. T. Barnum", color: "#70586f", ink: "#fffaf0", symbol: "⌘", category: "Personal Development & Economics", path: "personal-development-economics/p-t-barnum_the-art-of-money-getting.epub", language: "en" },
  { id: "book-en-adam-smith_the-wealth-of-nations", title: "The Wealth of Nations", author: "Adam Smith", color: "#486c72", ink: "#fffaf0", symbol: "◇", category: "Personal Development & Economics", path: "personal-development-economics/adam-smith_the-wealth-of-nations.epub", language: "en" }
].map(b => ({ ...b, demo: true, progress: 0, added: 0 }));

function toast(t) {
  const elToast = $('#toast');
  if (!elToast) return;
  elToast.textContent = t;
  elToast.classList.add('show');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => elToast.classList.remove('show'), 3500);
}

const historyKey = 'leafReader';
let dismissingDialog, shownDialogRoute;
const currentRoute = () => history.state?.[historyKey];
const shelfRoute = () => ({ view, depth: 0 });
function writeRoute(route, replace = false) {
  history[replace ? 'replaceState' : 'pushState']({ ...history.state, [historyKey]: route }, '');
  $('#reader-back').hidden = route.depth < 2;
}

function showShelf(nextView, selectedCollection = '') {
  const fromDialog = Boolean(currentRoute()?.dialog);
  if (view === nextView && !fromDialog) return;
  if (view !== nextView) resetFilters();
  if (selectedCollection) collection = selectedCollection;
  view = nextView;
  window.scrollTo(0, 0);
  writeRoute(shelfRoute(), fromDialog);
  $('#dialog')?.close();
  render();
}

async function enterReader(entry, target = entry.cfi) {
  const focused = document.activeElement;
  returnFocus = focused?.closest('.hero') ? '.hero .primary'
    : focused?.closest('.book') ? '[data-book-id="' + CSS.escape(entry.id) + '"] .book-open' : null;
  const route = { view, bookId: entry.id, cfi: target, depth: 1 };
  writeRoute(route, Boolean(currentRoute()?.dialog));
  $('#dialog')?.close();
  await openBook(entry, target);
  if (!current && currentRoute()?.bookId === entry.id) history.back();
}

async function jumpReading(target) {
  const route = currentRoute();
  const reader = rendition;
  if (!reader || !target || route?.bookId !== current?.id) return;
  writeRoute({ view, bookId: current.id, cfi: target, depth: route.depth + 1 }, Boolean(route.dialog));
  $('#dialog')?.close();
  await reader.display(target);
}

async function restoreRoute(route) {
  if (!route) route = { view: 'library', depth: 0 };
  $('#dialog')?.close();
  if (route.dialog) {
    // Forward navigation restores the reading or shelf location beneath a dismissed dialog.
    route = { ...route, dialog: false };
    writeRoute(route, true);
  }
  $('#reader-back').hidden = route.depth < 2;
  if (view !== route.view) resetFilters();
  view = route.view;
  const entry = route.bookId && books.find(book => book.id === route.bookId);
  if (!entry) {
    if (current) closeReader();
    else render();
    if (route.bookId) writeRoute(shelfRoute(), true);
  } else if (current?.id !== entry.id) {
    await openBook(entry, route.cfi);
  } else if (route.cfi && current.cfi !== route.cfi) {
    await rendition?.display(route.cfi);
  }
}

window.addEventListener('popstate', safe(event => {
  const route = event.state?.[historyKey];
  const closing = dismissingDialog || ($('#dialog').open && shownDialogRoute);
  dismissingDialog = null;
  if (closing && route && !route.dialog && closing.view === route.view &&
      closing.bookId === route.bookId && closing.depth === route.depth) {
    $('#dialog').close();
    if (current?.id === route.bookId && current?.cfi) writeRoute({ ...route, cfi: current.cfi }, true);
    return;
  }
  return restoreRoute(route);
}));
$('#dialog').addEventListener('close', () => {
  if (!$('#dialog').open && currentRoute()?.dialog && !dismissingDialog) {
    dismissingDialog = currentRoute();
    history.back();
  }
});
$('#reader-back').onclick = () => history.back();

function dialog(title) {
  const titleEl = $('#dialog-title');
  const bodyEl = $('#dialog-body');
  if (titleEl) titleEl.textContent = title;
  if (bodyEl) bodyEl.replaceChildren();
  const d = $('#dialog');
  if (d && !d.open) {
    const route = currentRoute() || shelfRoute();
    if (!route.dialog) writeRoute({ ...route, dialog: true });
    shownDialogRoute = currentRoute();
    d.showModal();
  }
  sizeMobileDialog();
  if (current) { flushReading(); lastReadingTick = 0; }
  return bodyEl;
}

function sizeMobileDialog() {
  const viewport = window.visualViewport;
  const modal = $('#dialog');
  if (!viewport || !modal?.open) return;
  modal.style.setProperty('--dialog-bottom', Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop) + 'px');
  modal.style.setProperty('--dialog-viewport-height', viewport.height + 'px');
}
window.visualViewport?.addEventListener('resize', sizeMobileDialog);
window.visualViewport?.addEventListener('scroll', sizeMobileDialog);

function field(parent, label, input) {
  const l = el('label', undefined, 'field');
  l.append(el('span', label), input);
  parent.append(l);
  return input;
}

function download(data, name, type = 'application/json') {
  const a = el('a');
  a.href = URL.createObjectURL(new Blob([data], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
}

async function save() {
  await put('meta', { books, annotations, vocabulary, sessions, prefs });
}

function safe(fn) {
  return async (...args) => {
    try {
      return await fn(...args);
    } catch (e) {
      console.error(e);
      toast(e.message || 'Something went wrong. Please try again.');
    }
  };
}

window.addEventListener('unhandledrejection', e => {
  toast(e.reason?.message || 'Unable to complete that action.');
  e.preventDefault();
});

const dismissBtn = $('#dismiss');
if (dismissBtn) dismissBtn.onclick = () => $('#dialog')?.close();

function render() {
  document.querySelectorAll('[data-view]').forEach(b => {
    b.classList.toggle('active', b.dataset.view === view);
    if (b.dataset.view === view) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  });
  $('#mobile-more').classList.toggle('active', !['library','reading','annotations'].includes(view));
  $('#breadcrumb').textContent = new Date().toLocaleDateString('en', {weekday:'long', month:'long', day:'numeric'});
  updateGoal();
  const countEl = $('#count');
  if (countEl) countEl.textContent = books.length;
  const c = $('#content');
  if (!c) return;
  c.replaceChildren();
  if (['library', 'reading', 'favorites', 'completed'].includes(view)) renderLibrary(c);
  else if (view === 'collections') collectionsPage(c);
  else if (view === 'settings') settingsPage(c);
  else if (view === 'statistics') stats(c);
  else savedPage(c);
}

function selectControl(label, options, value, onChange) {
  const input = el('select');
  input.setAttribute('aria-label', label);
  for (const [key, text] of options) input.add(new Option(text, key));
  input.value = value;
  input.onchange = () => onChange(input.value);
  return input;
}

function resetFilters() {
  query = category = collection = language = statusFilter = '';
  filter = 'all';
  shelfLimit = shelfBatch;
}

function renderLibrary(c) {
  const heading = {library: 'My library', reading: 'Currently reading', favorites: 'Favorites', completed: 'Completed'};
  const count = el('span');
  count.id = 'shelf-count';
  count.setAttribute('role', 'status');
  $('#breadcrumb').replaceChildren(el('h1', heading[view]), count);
  if (view === 'library') {
    const feature = spotlight(books, enterReader);
    if (feature) c.append(feature);
  }

  const toolbar = el('div', undefined, 'shelf-bar');
  const tools = el('div', undefined, 'tools');
  const search = el('input');
  search.type = 'search';
  search.placeholder = 'Search library';
  search.value = query;
  search.setAttribute('aria-label', 'Search your books');
  search.oninput = () => { query = search.value; drawGrid(); };
  const find = el('label', undefined, 'shelf-search');
  find.append(icon('search'), search, el('kbd', '/'));
  const panel = el('div', undefined, 'refine');
  panel.id = 'refine';
  panel.hidden = !refining;
  const toggle = btn('Filters', () => {
    refining = !refining;
    panel.hidden = !refining;
    toggle.setAttribute('aria-expanded', String(refining));
  });
  toggle.id = 'refine-toggle';
  toggle.setAttribute('aria-expanded', String(refining));
  toggle.setAttribute('aria-controls', panel.id);
  const layout = iconButton(list ? 'grid' : 'list', list ? 'Switch to grid view' : 'Switch to list view', () => {
    prefs.list = list = !list;
    save();
    render();
    $('#shelf-layout').focus();
  });
  layout.id = 'shelf-layout';
  tools.append(find, toggle, layout);
  const control = (label, options, value, change) => {
    field(panel, label, selectControl(label, options, value, v => { change(v); drawGrid(); }));
  };
  control('Sort books', [['recent','Recently added'], ['opened','Recently opened'], ['title','Title A–Z'],
    ['author','Author A–Z'], ['progress','Reading progress']], sort, v => { prefs.sort = sort = v; save(); });
  const unique = field => [...new Set(books.map(field).filter(Boolean))].sort((a,b) => a.localeCompare(b));
  const categories = unique(b => b.category);
  const collections = unique(b => b.collection);
  if (!categories.includes(category)) category = '';
  if (!collections.includes(collection)) collection = '';
  if (categories.length) control('Filter by category', [['','All categories'], ...categories.map(v => [v, v])], category, v => category = v);
  if (collections.length) control('Collection', [['','All collections'], ...collections.map(v => [v, v])], collection, v => collection = v);
  const codes = unique(languageOf);
  if (!codes.includes(language)) language = '';
  control('Language', [['','All languages'], ...codes.map(v => [v, langs[v] || v])], language, v => language = v);
  if (view === 'library' || view === 'favorites') control('Status', [['','Any progress'], ['unread','Unread'],
    ['started','In progress'], ['finished','Completed']], statusFilter, v => statusFilter = v);

  const tabs = el('div', undefined, 'tabs shelf-tabs');
  for (const [v, t] of [['all', 'All books'], ['later','Read later'], ['offline','Offline'], ['own', 'My imports'], ['demo', 'Catalogue']]) {
    const tab = btn(t, () => {
      filter = v;
      for (const item of tabs.children) {
        item.classList.toggle('active', item === tab);
        item.setAttribute('aria-pressed', String(item === tab));
      }
      drawGrid();
    }, filter === v ? 'active' : '');
    tab.setAttribute('aria-pressed', String(filter === v));
    tabs.append(tab);
  }
  toolbar.append(tabs, tools);
  c.append(toolbar, panel);
  const summary = el('div', undefined, 'shelf-summary');
  const activeFilters = el('span');
  activeFilters.id = 'active-filters';
  const reset = btn('Clear filters', () => {
    resetFilters();
    render();
    $('.tools input').focus();
  });
  reset.id = 'shelf-reset';
  summary.append(activeFilters, reset);
  c.append(summary);
  const grid = el('div');
  grid.id = 'books';
  const more = el('div', undefined, 'more-books');
  c.append(grid, more);
  drawGrid(true);
}

const shelfBatch = 24;
let shelfLimit = shelfBatch;

const toggleFavorite = safe(async (b, update) => {
  b.favorite = !b.favorite;
  update();
  try { await save(); }
  catch (error) {
    b.favorite = !b.favorite;
    update();
    throw error;
  }
  if (view === 'favorites') drawGrid(true);
});

function drawGrid(keepLimit = false) {
  const grid = $('#books');
  if (!grid) return;
  grid.className = list ? 'list' : 'grid';
  grid.replaceChildren();
  const state = {category, collection, language, status: statusFilter, filter, view, query, sort};
  const shown = shelfBooks(books, state, downloads);
  const applied = [category, collection, language, statusFilter].filter(Boolean).length;
  const toggle = $('#refine-toggle');
  toggle.replaceChildren(icon('filter'), el('span', applied ? 'Filters (' + applied + ')' : 'Filters'));
  $('#shelf-count').textContent = shown.length + (shown.length === 1 ? ' book' : ' books');
  const refined = query.trim() || applied;
  const hero = $('.hero');
  if (hero) hero.hidden = !!refined || filter !== 'all';
  $('.shelf-summary').hidden = !refined && filter === 'all';
  const active = [query.trim() && '“' + query.trim() + '”', category, collection, langs[language] || language,
    {unread:'Unread', started:'In progress', finished:'Completed'}[statusFilter]].filter(Boolean);
  $('#active-filters').textContent = active.join(' · ') || $('.shelf-tabs .active').textContent;
  $('#shelf-reset').hidden = !refined && filter === 'all';
  if (!keepLimit) shelfLimit = shelfBatch;
  const more = $('.more-books');
  let rendered = 0;
  function appendBatch() {
    const fragment = document.createDocumentFragment();
    while (rendered < Math.min(shown.length, shelfLimit)) {
      const b = shown[rendered++];
      fragment.append(bookCard(b, {openBook: enterReader, options: bookMenu, toggleFavorite,
        offline: !b.demo || downloads.has(b.id)}));
    }
    grid.append(fragment);
    more.replaceChildren();
    more.hidden = rendered === shown.length;
    if (!more.hidden) {
      const extend = btn('Show more books', event => {
        const firstNew = rendered;
        shelfLimit += shelfBatch;
        appendBatch();
        if (!event.detail) grid.children[firstNew]?.querySelector('.book-open').focus();
      });
      more.append(extend, el('span', rendered + ' of ' + shown.length));
    }
  }
  appendBatch();
  if (!shown.length) {
    const empty = el('div', undefined, 'empty');
    const hints = {later: 'Open a book’s ••• menu and choose Read later.', offline: 'Import a book or choose Save offline in a book’s ••• menu.',
      own: 'Import an EPUB to see it here.', demo: 'No catalogue books here.'};
    const views = {favorites: 'Tap ♡ on a book to add it to Favorites.', completed: 'Finished books will appear here.',
      reading: 'Open a book to start reading.', library: 'Import an EPUB to get started.'};
    empty.append(el('p', refined ? 'No matches. Try fewer keywords or clear the filters.' : hints[filter] || views[view]));
    if (!refined && (filter === 'own' || filter === 'offline' || !books.length)) {
      empty.append(btn('＋ Import an EPUB', () => $('#files').click(), 'primary'));
    }
    grid.append(empty);
  }
}

const pendingDownloads = new Set();
function downloadButton(b) {
  const label = () => downloads.has(b.id) ? 'Remove offline copy' : 'Save offline';
  const button = btn(label(), async () => {
    if (pendingDownloads.has(b.id)) return;
    pendingDownloads.add(b.id);
    button.disabled = true;
    const removing = downloads.has(b.id);
    button.textContent = removing ? 'Removing…' : 'Saving…';
    try {
      if (removing) {
        await remove('offline:' + b.id);
        downloads.delete(b.id);
      } else {
        const bytes = await fetchCatalogue(b);
        const archive = await JSZip.loadAsync(bytes);
        if (!archive.file('META-INF/container.xml')) throw Error('Invalid EPUB download.');
        if (!books.includes(b)) return;
        await put('offline:' + b.id, bytes);
        downloads.add(b.id);
      }
      if (button.isConnected) $('#dialog').close();
      if (!current) render();
      toast(removing ? 'Offline copy removed. Reading progress kept.' : 'Saved for offline reading.');
    } catch (error) {
      button.textContent = 'Retry · ' + label();
      const message = error.name === 'QuotaExceededError' ? 'Not enough browser storage.' : error.message;
      if (button.isConnected) button.after(el('p', message, 'muted'));
      else toast(message);
    } finally {
      button.disabled = false;
      pendingDownloads.delete(b.id);
    }
  });
  return button;
}

function promptDialog(title, label, defaultValue, onConfirm) {
  const d = dialog(title);
  d.className = 'stack';
  const form = el('form');
  form.className = 'stack';
  form.onsubmit = e => {
    e.preventDefault();
    const val = input.value.trim();
    $('#dialog')?.close();
    onConfirm(val);
  };
  form.append(el('label', label));
  const input = el('input');
  input.value = defaultValue || '';
  input.required = true;
  form.append(input, btn('Save', undefined, 'primary'));
  d.append(form);
  setTimeout(() => { input.focus(); input.select(); }, 50);
}

function collectionsPage(container) {
  showCollections(container, books, {
    dialog,
    openShelf(name) {
      showShelf('library', name);
    },
    async commit(changes, name) {
      const original = changes.map(([b]) => [b, b.collection]);
      for (const [b, value] of changes) b.collection = value;
      try { await save(); }
      catch (error) {
        for (const [b, value] of original) b.collection = value;
        throw error;
      }
      $('#dialog').close();
      render();
      toast(name ? 'Collection saved.' : 'Collection removed. All books kept.');
    }
  });
}

function setCollection(b) {
  const body = dialog('Set collection');
  body.className = 'stack';
  const groups = collectionGroups(books);
  const choice = selectControl('Collection', [['', 'No collection'], ...groups.map(([name]) => [name, name])],
    b.collection || '', () => {});
  field(body, 'Collection', choice);
  const input = el('input');
  input.maxLength = 100;
  field(body, 'Or create a new one', input);
  body.append(btn('Save', safe(async () => {
    const previous = b.collection;
    const title = input.value.trim().normalize();
    const existing = groups.find(([name]) => name.normalize().toLowerCase() === title.toLowerCase());
    b.collection = existing?.[0] || title || choice.value;
    try { await save(); }
    catch (error) { b.collection = previous; throw error; }
    $('#dialog').close();
    render();
  }), 'primary'));
}

function bookMenu(b) {
  const d = dialog(b.title || 'Book options');
  d.className = 'stack';
  d.append(el('p', [b.author, b.publisher, b.language].filter(Boolean).join(' · ')));
  d.append(
    btn(b.later ? 'Remove from Read later' : 'Read later', safe(async () => {
      b.later = !b.later;
      await save();
      $('#dialog').close();
      render();
    })),
    b.demo ? downloadButton(b) : el('small', 'Imported · Available offline'),
    btn('Set collection', () => setCollection(b)),
    btn('Rename display title', () => {
      promptDialog('Rename title', 'Book title:', b.title, title => {
        if (title) {
          b.title = title;
          save();
          render();
        }
      });
    }),
    btn(b.completed ? 'Mark as unread' : 'Mark as completed', () => {
      b.completed = !b.completed;
      save();
      render();
      $('#dialog')?.close();
    }),
    btn('Remove from this device', async () => {
      if (pendingDownloads.has(b.id)) {
        d.append(el('p', 'Wait for the offline download to finish first.'));
        return;
      }
      if (!confirm('Remove this book and its annotations from this device?')) return;
      if (b.demo) {
        try { localStorage.setItem('removed_' + b.id, '1'); } catch {}
      }
      await remove(b.demo ? 'offline:' + b.id : b.id);
      downloads.delete(b.id);
      books = books.filter(x => x.id !== b.id);
      annotations = annotations.filter(x => x.bookId !== b.id);
      await save();
      render();
      $('#dialog')?.close();
      toast('Book removed from library.');
    })
  );
}

async function importFiles(files) {
  for (const file of files) {
    if (!file.name.toLowerCase().endsWith('.epub')) {
      toast('Please choose an EPUB file.');
      continue;
    }
    if (file.size > 100 * 1024 * 1024) {
      toast('Please use an EPUB smaller than 100 MB.');
      continue;
    }
    toast('Importing ' + file.name + '…');
    let temp;
    try {
      const data = await file.arrayBuffer();
      const hash = crypto.subtle ? Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', data))).map(v => v.toString(16).padStart(2, '0')).join('') : null;
      if (hash && books.some(b => b.hash === hash)) {
        toast('This book is already in your library.');
        continue;
      }
      const zip = await JSZip.loadAsync(data);
      const unpacked = Object.values(zip.files).reduce((n, f) => n + (f._data?.uncompressedSize || 0), 0);
      if (unpacked > 350 * 1024 * 1024 || Object.keys(zip.files).length > 15000) throw Error('This EPUB exceeds safe archive limits.');
      if (!zip.file('META-INF/container.xml')) throw Error('This file is not a valid EPUB.');
      temp = ePub(data);
      await temp.ready;
      const m = await temp.loaded.metadata;
      let coverData = null;
      try {
        const url = await temp.coverUrl();
        if (url) {
          const blob = await (await fetch(url)).blob();
          if (blob.type.startsWith('image/')) {
            coverData = await new Promise(resolve => {
              const r = new FileReader();
              r.onload = () => resolve(r.result);
              r.readAsDataURL(blob);
            });
          }
        }
      } catch {}
      const id = uid();
      await put(id, data);
      books.unshift({
        id,
        hash,
        title: m.title || file.name.replace(/\.epub$/i, ''),
        author: m.creator || 'Unknown author',
        language: m.language,
        publisher: m.publisher,
        cover: coverData,
        added: Date.now(),
        progress: 0
      });
      await save();
      toast('Book added to your shelf.');
    } catch (e) {
      toast('Could not import ' + file.name + ': ' + e.message);
    } finally {
      temp?.destroy();
    }
  }
  render();
}

const importBtn = $('#import');
if (importBtn) importBtn.onclick = () => $('#files')?.click();
const filesInput = $('#files');
if (filesInput) filesInput.onchange = e => {
  const files = [...e.target.files];
  e.target.value = '';
  importFiles(files);
};

document.addEventListener('dragover', e => { e.preventDefault(); document.body.classList.add('drop'); });
document.addEventListener('dragleave', () => document.body.classList.remove('drop'));
document.addEventListener('drop', e => {
  e.preventDefault();
  document.body.classList.remove('drop');
  if (e.dataTransfer?.files?.length) importFiles(e.dataTransfer.files);
});

document.querySelectorAll('[data-view]').forEach(b => b.onclick = () => showShelf(b.dataset.view));
$('.brand').onclick = event => {
  event.preventDefault();
  showShelf('library');
};

const mobileMoreBtn = $('#mobile-more');
if (mobileMoreBtn) {
  mobileMoreBtn.onclick = () => {
    const d = dialog('More in Leaf Reader');
    d.className = 'stack';
    for (const [v, t] of [['favorites', 'Favorites'], ['completed', 'Completed'], ['collections', 'Collections'], ['vocabulary', 'Vocabulary'], ['statistics', 'Reading insights'], ['settings', 'Settings & backup']]) {
      d.append(btn(t, () => showShelf(v)));
    }
  };
}

function getFlatToc(items = [], depth = 0, flat = []) {
  for (const item of items) {
    flat.push({ ...item, depth });
    if (item.subitems && item.subitems.length) getFlatToc(item.subitems, depth + 1, flat);
  }
  return flat;
}

function getTocWithPages(bookInstance, nav) {
  if (bookInstance.leafPageRanges) return bookInstance.leafPageRanges;
  const positions = new Map(bookInstance.leafChapterPositions?.map(item => [item.href, item]));
  const flat = getFlatToc(nav?.toc || []);
  if (!flat.length) return [];
  const hasLocations = Boolean(bookInstance?.locations?.length());
  const totalPages = hasLocations ? bookInstance.locations.length() : (bookInstance?.spine?.length || 1);
  for (const entry of flat) {
    const sec = bookInstance?.spine?.get(entry.href);
    entry.spineIndex = sec ? sec.index : -1;
    entry.startLoc = null;
    if (hasLocations && sec) {
      const posItem = positions.get(entry.href);
      const cfi = posItem?.cfi || (!entry.href.includes('#') ? `epubcfi(${sec.cfiBase}!/4/2/1:0)` : null);
      if (cfi) {
        try {
          const loc = bookInstance.locations.locationFromCfi(cfi);
          if (loc >= 0) entry.startLoc = loc;
        } catch {}
      }
    }
  }
  for (let i = 0; i < flat.length; i++) {
    const curr = flat[i];
    if (hasLocations && curr.startLoc !== null) {
      let next;
      for (let j = i + 1; j < flat.length; j++) {
        if (flat[j].startLoc > curr.startLoc) { next = flat[j]; break; }
      }
      const startPage = curr.startLoc + 1;
      let endPage = (next && next.startLoc !== null) ? next.startLoc : totalPages;
      if (endPage < startPage) endPage = startPage;
      curr.startPage = startPage;
      curr.endPage = endPage;
      curr.pageRange = startPage === endPage ? `p. ${startPage}` : `pp. ${startPage}–${endPage}`;
    } else if (curr.spineIndex >= 0) {
      let next;
      for (let j = i + 1; j < flat.length; j++) {
        if (flat[j].spineIndex > curr.spineIndex) { next = flat[j]; break; }
      }
      const startSec = curr.spineIndex + 1;
      const endSec = (next && next.spineIndex >= 0) ? next.spineIndex : totalPages;
      curr.startPage = startSec;
      curr.endPage = Math.max(startSec, endSec);
      curr.pageRange = startSec === endSec ? `p. ${startSec}` : `pp. ${startSec}–${endSec}`;
    } else {
      curr.pageRange = '';
    }
  }
  if (bookInstance.leafLocationsReady && bookInstance.leafChapterPositions) bookInstance.leafPageRanges = flat;
  return flat;
}

function getActiveChapter(bookInstance, nav, loc) {
  if (!nav?.toc?.length) return null;
  if (loc?.start?.cfi && bookInstance?.leafChapterPositions?.length) {
    try {
      const cfi = new ePub.CFI();
      const nearest = chapterAt(bookInstance, loc.end?.cfi || loc.start.cfi, (a,b) => cfi.compare(a,b));
      if (nearest) return nearest;
    } catch { /* Fall back to spine order for a malformed chapter address. */ }
  }
  const flat = getFlatToc(nav.toc);
  const spineIdx = loc?.start?.index ?? -1;
  const currentLoc = (bookInstance?.leafLocationsReady && loc?.start?.cfi) ? bookInstance.locations.locationFromCfi(loc.start.cfi) : null;
  if (currentLoc !== null && currentLoc >= 0) {
    let active = null;
    for (const item of flat) {
      const sec = bookInstance.spine?.get(item.href);
      if (sec && !item.href.includes('#')) {
        const locStart = bookInstance.locations.locationFromCfi(`epubcfi(${sec.cfiBase}!/4/2/1:0)`);
        if (locStart >= 0 && locStart <= currentLoc) active = item;
      }
    }
    if (active) return active;
  }
  if (spineIdx >= 0) {
    let active = null;
    for (const item of flat) {
      const sec = bookInstance.spine?.get(item.href);
      if (sec && sec.index <= spineIdx && (!active || (bookInstance.spine?.get(active.href)?.index ?? -1) < sec.index)) {
        active = item;
      }
    }
    if (active) return active;
  }
  return flat[0] || null;
}

async function updateReaderStatus(loc) {
  if (!current || !book) return;
  const statusBook = book;
  const statusCurrent = current;
  let chapterName = '';
  try {
    const nav = await statusBook.loaded.navigation;
    const activeChapter = getActiveChapter(statusBook, nav, loc);
    if (activeChapter?.label) chapterName = activeChapter.label.trim();
  } catch {}
  if (book !== statusBook || current !== statusCurrent) return;
  current.chapter = chapterName;
  $('#reader-progress').value = current.progress || 0;
  updateBookmark();
  const hasLocs = book.leafLocationsReady;
  let pageInfo = '';
  if (hasLocs && loc?.start?.cfi) {
    const curLoc = book.locations.locationFromCfi(loc.start.cfi);
    const total = book.locations.length();
    if (curLoc >= 0) pageInfo = `p. ${curLoc + 1}/${total} · `;
  }
  const readerTitle = $('#reader-title');
  if (readerTitle) {
    readerTitle.textContent = chapterName ? `${current.title} — ${chapterName}` : current.title;
    readerTitle.title = readerTitle.textContent;
  }
  const pos = $('#position');
  if (pos) {
    const displayed = loc?.start?.displayed;
    const section = 'Section ' + ((loc?.start?.index || 0) + 1);
    const progress = hasLocs ? pageInfo + Math.round(current.progress || 0) + '%'
      : displayed?.total > 1 ? section + ' · ' + displayed.page + '/' + displayed.total
        : section + ' of ' + book.spine.length;
    const label = (chapterName ? chapterName + ' · ' : '') + progress;
    pos.title = label;
    pos.setAttribute('aria-label', label + '. Jump to page or percentage');
    pos.replaceChildren(el('span', chapterName ? chapterName + ' · ' : '', 'position-title'), el('span', progress));
  }
}

function jumpPageDialog() {
  if (!book || !rendition) return;
  const jumpBook = book;
  const jumpRendition = rendition;
  const d = dialog('Go to page');
  d.className = 'stack';

  const form = el('form', undefined, 'stack');
  form.id = 'jump-page-form';
  const mode = el('select');
  const pageMode = el('option', 'Page');
  pageMode.value = 'page';
  const percentMode = el('option', 'Percentage');
  percentMode.value = 'percent';
  mode.append(pageMode, percentMode);
  field(form, 'Jump by', mode);

  const input = el('input');
  input.type = 'number';
  input.inputMode = 'numeric';
  input.required = true;
  field(form, 'Destination', input);

  const hint = el('p', undefined, 'muted');
  hint.setAttribute('role', 'status');
  form.append(hint);

  const pageCount = () => jumpBook.leafLocationsReady ? jumpBook.locations.length() : 0;
  function updateLimits() {
    const total = pageCount();
    percentMode.disabled = !total;
    pageMode.textContent = total ? 'Page' : 'Section';
    const isPercent = mode.value === 'percent';
    input.min = isPercent ? '0' : '1';
    input.max = String(isPercent ? 100 : total || jumpBook.spine.length);
    hint.textContent = total
      ? (isPercent ? 'Enter a percentage from 0 to 100.' : `Enter a page from 1 to ${total}.`)
      : 'Pages are being indexed. You can jump to a section in the meantime.';
  }
  function fillCurrent() {
    updateLimits();
    const loc = jumpRendition.currentLocation();
    const total = pageCount();
    const page = total && loc?.start?.cfi ? jumpBook.locations.locationFromCfi(loc.start.cfi) : -1;
    input.value = String(mode.value === 'percent' ? Math.round(current.progress || 0)
      : total ? Math.max(1, page + 1) : (loc?.start?.index ?? 0) + 1);
  }
  mode.onchange = fillCurrent;
  form.addEventListener('leaf:locations-ready', fillCurrent);
  fillCurrent();

  async function jump(destination, byPercent = false) {
    if (book !== jumpBook || rendition !== jumpRendition) return;
    const total = pageCount();
    const target = byPercent
      ? (total ? jumpBook.locations.cfiFromPercentage(destination / 100) : null)
      : total ? jumpBook.locations.cfiFromLocation(destination - 1)
        : jumpBook.spine.get(destination - 1)?.href;
    if (!target) throw Error('This reading position is unavailable.');
    await jumpReading(target);
  }

  form.onsubmit = safe(async e => {
    e.preventDefault();
    await jump(input.valueAsNumber, mode.value === 'percent');
  });

  const quickRow = el('div', undefined, 'swatches');
  const quickJump = (label, fraction) => {
    const button = btn(label, safe(() => {
      const total = pageCount() || jumpBook.spine.length;
      return jump(Math.round((total - 1) * fraction) + 1);
    }));
    button.type = 'button';
    return button;
  };
  quickRow.append(quickJump('Start', 0), quickJump('Middle', 0.5), quickJump('End', 1));
  const submit = btn('Go →', undefined, 'primary');
  submit.type = 'submit';
  form.append(quickRow, submit);
  d.append(form);
  input.focus();
  input.select();
}

function disposeReader() {
  const oldRendition = rendition;
  const oldBook = book;
  const pending = firstDisplay;
  rendition = null;
  book = null;
  firstDisplay = null;
  $('#viewer').replaceChildren();
  const dispose = () => {
    try { oldRendition?.destroy(); } catch {}
    try { oldBook?.destroy(); } catch {}
  };
  if (pending) pending.then(dispose, dispose);
  else dispose();
}

async function fetchCatalogue(b) {
  let response;
  try { response = await fetch('library/' + b.path); }
  catch { throw Error('Connect to the internet or choose a book from Offline.'); }
  if (response.ok === false) throw Error('This book could not be downloaded. Try again later.');
  return response.arrayBuffer();
}

async function bookBytes(b) {
  if (!b.demo) return get(b.id);
  if (b.id && downloads.has(b.id)) {
    const bytes = await get('offline:' + b.id);
    if (bytes) return bytes;
    downloads.delete(b.id);
  }
  return fetchCatalogue(b);
}

async function openBook(b, startAt = b.cfi) {
  const request = ++readerRequest;
  let openedBook;
  const active = () => request === readerRequest;
  try {
    current = b;
    $('#reader').hidden = false;
    $('#main').inert = true;
    $('.sidebar').inert = true;
    $('#reader').focus?.({preventScroll: true});
    document.body.style.overflow = 'hidden';
    selected = null;
    $('#reader-title').textContent = b.title;
    $('#reader-progress').value = b.progress || 0;
    $('#position').textContent = 'Opening book…';
    const loader = $('#reader-loading');
    if (loader) {
      loader.hidden = false;
      const lt = $('#reader-loading-text');
      if (lt) lt.textContent = 'Opening ' + (b.title || 'book') + '…';
    }
    disposeReader();

    const data = await bookBytes(b);
    if (!active()) return;
    if (!data) throw Error('Book data is missing. Please import it again.');

    openedBook = ePub(data);
    book = openedBook;
    await openedBook.ready;
    if (!active()) { openedBook.destroy(); return; }

    openedBook.spine.hooks.content.register(doc => {
      const policy = doc.createElement('meta');
      policy.setAttribute('http-equiv', 'Content-Security-Policy');
      policy.setAttribute('content', "default-src 'none'; img-src blob: data:; style-src 'unsafe-inline' blob: data:; font-src blob: data:; media-src blob: data:; connect-src 'none'; form-action 'none';");
      doc.querySelectorAll('script,iframe,object,embed,form,base,meta[http-equiv]').forEach(n => n.remove());
      doc.querySelectorAll('*').forEach(n => {
        for (const a of [...n.attributes]) {
          if (/^on/i.test(a.name) || /^(javascript|vbscript):/i.test(a.value.trim())) n.removeAttribute(a.name);
        }
        if (n.tagName.toLowerCase() !== 'a') {
          for (const key of ['src', 'href', 'xlink:href']) {
            if (/^(https?:)?\/\//i.test(n.getAttribute(key) || '')) n.removeAttribute(key);
          }
        }
      });
      doc.head?.prepend(policy);
    });

    const mount = el('div', undefined, 'reader-mount');
    $('#viewer').append(mount);
    rendition = openedBook.renderTo(mount, {
      width: '100%',
      height: '100%',
      flow: prefs.flow,
      spread: prefs.spread || 'none',
      allowScriptedContent: false
    });

    rendition.hooks.content.register(contents => {
      const doc = contents.document;
      doc.querySelectorAll('script,iframe,object,embed,form').forEach(n => n.remove());
      const section = openedBook.spine.get(contents.sectionIndex !== undefined ? contents.sectionIndex : (contents.cfiBase || contents.section?.href));
      if (section) {
        installBookLinks(doc, section, openedBook, rendition, {
          confirmExternal: msg => confirm(msg || 'Open this external website?'),
          openExternal: href => window.open(href, '_blank', 'noopener,noreferrer'),
          showError: msg => toast(msg),
          navigate: jumpReading
        });
      }

      doc.addEventListener('keydown', keys);
      doc.addEventListener('pointerdown', () => { expandTools(false); noteActivity(); });

      updateReadingGestures(contents);
      let touchStart;
      doc.addEventListener('touchstart', e => {
        const touch = e.touches.length === 1 ? e.touches[0] : null;
        touchStart = touch && !isInteractiveSwipeTarget(e.target) && { id: touch.identifier, x: touch.clientX, y: touch.clientY };
      }, { passive: true });
      doc.addEventListener('touchcancel', () => { touchStart = null; }, { passive: true });
      doc.addEventListener('touchend', e => {
        const start = touchStart;
        touchStart = null;
        if (!start || e.touches.length || !active() || contents.window.getSelection()?.toString()) return;
        if (isInteractiveSwipeTarget(e.target)) return;
        const touch = Array.from(e.changedTouches).find(t => t.identifier === start.id);
        if (!touch) return;
        const dx = touch.clientX - start.x;
        const dy = touch.clientY - start.y;
        const horizontal = Math.abs(dx) >= 48 && Math.abs(dx) > Math.abs(dy) * 1.5;
        const vertical = prefs.flow === 'paginated' && Math.abs(dy) >= 48 && Math.abs(dy) > Math.abs(dx) * 1.5;
        if (!horizontal && !vertical) return;
        if (e.cancelable) e.preventDefault();
        noteActivity();
        const rtl = openedBook.package?.metadata?.direction === 'rtl';
        const forward = horizontal ? (rtl ? dx > 0 : dx < 0) : dy < 0;
        if (forward) rendition?.next();
        else rendition?.prev();
      }, { passive: false });

      doc.addEventListener('selectionchange', () => {
        if (!contents.window.getSelection().toString()) $('#selection').hidden = true;
      });
    });

    rendition.on('selected', (cfi, contents) => {
      if ($('#selection').hidden || selected?.cfi !== cfi) setSelectionExpanded(false);
      selected = { cfi, text: contents.window.getSelection().toString() };
      $('#selection').hidden = !selected.text;
    });

    rendition.on('relocated', loc => {
      if (!active()) return;
      b.cfi = loc.start.cfi;
      const route = currentRoute();
      if (route?.bookId === b.id && !route.dialog && route.cfi !== b.cfi) writeRoute({ ...route, cfi: b.cfi }, true);
      selected = null;
      $('#selection').hidden = true;
      b.opened = Date.now();
      if (openedBook.leafLocationsReady) {
        const pct = openedBook.locations.percentageFromCfi(b.cfi);
        if (typeof pct === 'number' && !isNaN(pct)) {
          b.progress = Math.max(0, Math.min(100, pct * 100));
        }
      } else if (b.progress === undefined || b.progress === null) {
        b.progress = Math.max(0, Math.min(100, (loc.start.index / Math.max(1, openedBook.spine.length - 1)) * 100));
      }
      updateReaderStatus(loc);
      save();
    });

    rendition.on('rendered', (section, view) => {
      if (!active()) return;
      const loader = $('#reader-loading');
      if (loader) loader.hidden = true;
      for (const a of annotations.filter(a => a.bookId === b.id && a.type !== 'bookmark')) {
        paint(a);
      }
    });

    applyAppearance();
    const cfiCompare = new ePub.CFI();
    const restoredLocations = restoreBookLocations(openedBook, b.locations, (a, z) => cfiCompare.compare(a, z));
    openedBook.leafLocationsReady = restoredLocations;
    if (!restoredLocations) {
      openedBook.locations._locations = [];
      openedBook.locations.total = 0;
      b.locations = null;
    }

    const openingRendition = rendition;
    firstDisplay = displayWithResumeRecovery(target => openingRendition.display(target), startAt, active);
    const recovered = await firstDisplay;
    if (!active()) return;
    firstDisplay = null;
    if (recovered) toast('Saved reading position unavailable. Opened from the beginning.');

    if (loader) loader.hidden = true;

    for (const a of annotations.filter(a => a.bookId === b.id && a.type !== 'bookmark')) {
      paint(a);
    }

    (async () => {
      try {
        const nav = await openedBook.loaded.navigation;
        if (!active()) return;
        await prepareBookChapters(openedBook, nav, active);
        if (active()) updateReaderStatus(rendition?.currentLocation());
      } catch {}
      if (!active()) return;
      if (!restoredLocations) await openedBook.locations.generate(600);
      if (!active()) return;
      openedBook.leafLocationsReady = Boolean(openedBook.locations.length());
      if (!restoredLocations) b.locations = openedBook.locations.save();
      const cur = rendition?.currentLocation();
      if (cur?.start?.cfi) {
        b.progress = Math.max(0, Math.min(100, openedBook.locations.percentageFromCfi(cur.start.cfi) * 100));
        updateReaderStatus(cur);
      }
      if ($('#dialog')?.open) {
        if (!restoredLocations && openedBook.leafLocationsReady) {
          $('#jump-page-form')?.dispatchEvent(new Event('leaf:locations-ready'));
        }
        $('.toc-list')?.dispatchEvent(new Event('leaf:locations-ready'));
      }
      save();
    })().catch(() => {});

    noteActivity();
    syncReading();
  } catch (e) {
    if (!active()) return;
    const loader = $('#reader-loading');
    if (loader) loader.hidden = true;
    toast('Unable to open book: ' + e.message);
    closeReader();
  }
}

function closeReader() {
  flushReading();
  lastReadingTick = 0;
  setTimer(0);
  expandTools(false);
  readerRequest++;
  if (document.fullscreenElement === document.documentElement) document.exitFullscreen()?.catch(() => {});
  $('#reader').hidden = true;
  $('#main').inert = false;
  $('.sidebar').inert = false;
  document.body.style.overflow = '';
  selected = null;
  $('#selection').hidden = true;
  const loader = $('#reader-loading');
  if (loader) loader.hidden = true;
  stopTTS();
  window.speechSynthesis?.cancel();
  disposeReader();
  current = null;
  render();
  if (returnFocus) $(returnFocus)?.focus({preventScroll: true});
  returnFocus = null;
}

const moreTools = $('#reader-more');
function expandTools(expanded) {
  moreTools.setAttribute('aria-expanded', String(expanded));
}
moreTools.onclick = () => expandTools(moreTools.getAttribute('aria-expanded') !== 'true');
document.addEventListener('click', event => {
  if (!moreTools.contains(event.target)) expandTools(false);
});

let sleepDeadline = 0;
let sleepTick;
function updateTimer() {
  const seconds = Math.ceil((sleepDeadline - Date.now()) / 1000);
  if (sleepDeadline && seconds <= 0) {
    setTimer(0);
    stopTTS();
    if ($('#dialog').open && $('#dialog-body').classList.contains('tts-panel')) $('#dialog').close();
    toast('Sleep timer finished.');
    return;
  }
  const label = sleepDeadline ? Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0') : 'Timer';
  $('#timer').textContent = label;
  $('#timer').setAttribute('aria-label', sleepDeadline ? 'Sleep timer · ' + label : 'Sleep timer');
  moreTools.classList.toggle('timed', !!sleepDeadline);
  const status = $('#timer-status');
  if (status) status.textContent = sleepDeadline ? 'Time left · ' + label : 'Timer off';
}

function setTimer(minutes) {
  clearInterval(sleepTick);
  sleepDeadline = minutes ? Date.now() + minutes * 60000 : 0;
  if (minutes) sleepTick = setInterval(updateTimer, 1000);
  updateTimer();
}

function timerControl() {
  const group = el('div', undefined, 'timer-group');
  const status = el('span', undefined, 'muted');
  status.id = 'timer-status';
  const options = el('div', undefined, 'swatches');
  for (const minutes of [5, 15, 30, 60, 0]) {
    options.append(btn(minutes ? minutes + ' min' : 'Off', () => setTimer(minutes)));
  }
  group.append(status, options);
  return group;
}
$('#timer').onclick = () => {
  const d = dialog('Sleep timer');
  d.className = '';
  d.append(el('p', 'At the end of the countdown, read aloud stops and your book stays open.'), timerControl());
  updateTimer();
};

const closeReaderBtn = $('#close-reader');
if (closeReaderBtn) closeReaderBtn.onclick = () => {
  const depth = currentRoute()?.depth;
  if (depth) history.go(-depth);
  else closeReader();
};
const prevBtn = $('#previous');
if (prevBtn) prevBtn.onclick = () => { noteActivity(); rendition?.prev(); };
const nextBtn = $('#next');
if (nextBtn) nextBtn.onclick = () => { noteActivity(); rendition?.next(); };
const focusBtn = $('#focus');
if (focusBtn) {
  focusBtn.hidden = !document.fullscreenEnabled;
  focusBtn.setAttribute('aria-pressed', 'false');
  focusBtn.onclick = safe(() => document.fullscreenElement
    ? document.exitFullscreen()
    : document.documentElement.requestFullscreen());
  document.addEventListener('fullscreenchange', () => {
    focusBtn.setAttribute('aria-pressed', String(Boolean(document.fullscreenElement)));
    sizeMobileDialog();
  });
}

const posEl = $('#position');
if (posEl) {
  posEl.onclick = () => jumpPageDialog();
  posEl.tabIndex = 0;
  posEl.setAttribute('role', 'button');
  posEl.setAttribute('aria-label', 'Jump to page number or percentage');
  posEl.onkeydown = e => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); posEl.click(); }
  };
}

function updateReadingGestures(contents) {
  const action = prefs.flow === 'paginated' ? 'pinch-zoom' : 'pan-y pinch-zoom';
  contents.document.documentElement.style.touchAction = action;
  contents.document.body.style.touchAction = action;
}

function colorLuminance(hex) {
  const channels = hex.slice(1).match(/../g).map(channel => {
    const value = parseInt(channel, 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
}

let previousTheme;
$('#theme-toggle').onclick = safe(async () => {
  const dark = document.body.classList.contains('dark');
  const next = previousTheme || (dark ? 'paper' : 'dark');
  previousTheme = prefs.theme;
  prefs.theme = next;
  applyAppearance();
  await save();
});

function applyAppearance() {
  const custom = prefs.theme === 'custom';
  const [bg, preferredFg] = (custom ? [prefs.customBg || '#f7f8f4', prefs.customFg || '#263d31'] : palettes[prefs.theme]) || palettes.paper;
  let fg = preferredFg;
  if (custom) {
    const background = colorLuminance(bg);
    const foreground = colorLuminance(fg);
    const contrast = (Math.max(background, foreground) + 0.05) / (Math.min(background, foreground) + 0.05);
    if (contrast < 4.5) fg = background >= 0.179 ? '#000000' : '#ffffff';
  }
  const dark = custom ? colorLuminance(bg) < 0.179 : ['dark', 'oled'].includes(prefs.theme);
  document.documentElement.style.colorScheme = dark ? 'dark' : 'light';
  $('meta[name="theme-color"]').content = bg;
  const muted = custom ? fg : dark ? '#a9b7a8' : prefs.theme === 'sepia' ? '#705943' : '#556557';
  document.documentElement.style.setProperty('--bg', bg);
  document.documentElement.style.setProperty('--text', fg);
  document.documentElement.style.setProperty('--panel', bg);
  document.documentElement.style.setProperty('--line', dark ? '#3a443c' : '#e5e8df');
  document.documentElement.style.setProperty('--muted', muted);
  document.documentElement.style.setProperty('--soft', dark ? '#344136' : '#eaf0e6');
  document.body.classList.toggle('dark', dark);
  const theme = $('#theme-toggle');
  theme.title = dark ? 'Switch to light theme' : 'Switch to dark theme';
  theme.setAttribute('aria-label', theme.title);
  theme.replaceChildren(icon(dark ? 'sun' : 'moon'));
  const viewer = $('#viewer');
  if (viewer) viewer.style.maxWidth = prefs.width + 'px';
  const headingColor = custom ? fg : dark ? (prefs.theme === 'oled' ? '#ffffff' : '#f0f5ee') : (prefs.theme === 'sepia' ? '#332314' : (prefs.theme === 'light' ? '#173e4d' : '#234433'));
  const linkColor = custom ? fg : dark ? '#8dc58b' : (prefs.theme === 'sepia' ? '#8a5c2d' : '#2c6d48');
  const cardBg = custom ? bg : dark ? (prefs.theme === 'oled' ? '#141414' : '#27312a') : (prefs.theme === 'sepia' ? '#ede2cb' : (prefs.theme === 'light' ? '#f4f7f8' : '#eef3eb'));
  const cardBorder = dark ? (prefs.theme === 'oled' ? '#333333' : '#3f4e43') : (prefs.theme === 'sepia' ? '#d8c7ad' : '#cdd8da');
  const noticeBg = custom ? bg : dark ? (prefs.theme === 'oled' ? '#231e13' : '#2c271b') : (prefs.theme === 'sepia' ? '#faedd3' : '#fff6db');
  const noticeBorder = '#d49b29';

  rendition?.themes.default({
    html: {
      'background': bg + ' !important',
      'color': fg + ' !important'
    },
    body: {
      'background': bg + ' !important',
      'color': fg + ' !important',
      'font-family': prefs.font + ' !important',
      'font-size': prefs.size + 'px !important',
      'line-height': prefs.line + ' !important',
      'padding': prefs.margin + 'px !important',
      'font-weight': prefs.weight + ' !important',
      'letter-spacing': prefs.letter + 'px !important',
      'word-spacing': prefs.word + 'px !important',
      'text-align': prefs.align + ' !important'
    },
    'figure': {
      'margin-inline': '0 !important',
      'max-inline-size': '100%',
      'break-inside': 'avoid'
    },
    'img': {
      'max-inline-size': '100% !important',
      'object-fit': 'contain'
    },
    'figure img': {
      'block-size': 'auto !important'
    },
    '.verseindex a': {
      'display': 'inline-block',
      'min-inline-size': '2em',
      'margin-inline-end': '0.4em',
      'text-align': 'center'
    },
    'h1, h2, h3, h4, h5, h6, dt': {
      'color': headingColor + ' !important'
    },
    'p': {
      'line-height': prefs.line + ' !important',
      'margin-bottom': prefs.paragraph + 'em !important',
      'color': fg + ' !important'
    },
    'a': {
      'color': linkColor + ' !important',
      'text-decoration': 'underline !important'
    },
    '.card, .template, .intro-child, .simple-intro, .wordhelp, .covertext, blockquote, pre': {
      'background': cardBg + ' !important',
      'color': fg + ' !important',
      'border-color': cardBorder + ' !important'
    },
    '.notice': {
      'background': noticeBg + ' !important',
      'color': fg + ' !important',
      'border-left-color': noticeBorder + ' !important'
    },
    '.meta, small, .pending, .eyebrow, figcaption, .num, .counts, .summary, .old-title, .end': {
      'color': muted + ' !important'
    },
    'table, th, td': {
      'color': fg + ' !important',
      'border-color': cardBorder + ' !important'
    },
    'hr': {
      'border-color': cardBorder + ' !important'
    }
  });
}

function appearance() {
  const d = dialog('Make yourself comfortable');
  d.className = '';
  const sw = el('div', undefined, 'swatches');
  Object.entries(palettes).forEach(([k, [bg, fg]]) => {
    const b = btn(k, () => {
      for (const option of sw.children) option.setAttribute('aria-pressed', String(option === b));
      previousTheme = undefined;
      prefs.theme = k;
      applyAppearance();
      save();
    });
    b.setAttribute('aria-pressed', String(prefs.theme === k));
    b.style.background = bg;
    b.style.color = fg;
    sw.append(b);
  });
  d.append(sw);
  const presets = el('div', undefined, 'swatches presets');
  for (const [label, size, line, margin] of [['Compact',16,1.5,12],['Balanced',19,1.7,20],['Large print',24,1.9,16]]) {
    presets.append(btn(label, () => {
      Object.assign(prefs, {size, line, margin});
      applyAppearance();
      save();
      appearance();
    }));
  }
  d.append(el('h3','Type presets'), presets);
  const advanced = el('details');
  advanced.append(el('summary', 'Spacing, alignment and custom colors'));

  for (const [label, key, min, max, step] of [
    ['Font size', 'size', 12, 32, 1],
    ['Line spacing', 'line', 1.2, 2.4, 0.1],
    ['Reading width', 'width', 360, 1100, 20],
    ['Font weight', 'weight', 300, 700, 100],
    ['Letter spacing', 'letter', 0, 3, 0.1],
    ['Word spacing', 'word', 0, 8, 0.5],
    ['Paragraph spacing', 'paragraph', 0, 3, 0.1],
    ['Page margins', 'margin', 8, 70, 2]
  ]) {
    const i = el('input');
    i.type = 'range';
    i.min = min;
    i.max = max;
    i.step = step;
    i.value = prefs[key];
    const container = key === 'size' || key === 'line' ? d : advanced;
    field(container, label, i);
    const output = el('output', i.value);
    i.parentElement.append(output);
    i.oninput = () => {
      output.value = i.value;
      prefs[key] = +i.value;
      applyAppearance();
      save();
    };
  }

  const f = el('select');
  ['Georgia', 'Arial', 'Times New Roman', 'serif', 'sans-serif'].forEach(t => f.append(el('option', t)));
  f.value = prefs.font;
  f.onchange = () => { prefs.font = f.value; applyAppearance(); save(); };
  field(d, 'Typeface', f);

  const align = el('select');
  ['left', 'justify', 'center'].forEach(t => align.append(el('option', t)));
  align.value = prefs.align;
  align.onchange = () => { prefs.align = align.value; applyAppearance(); save(); };
  field(advanced, 'Text alignment', align);

  for (const [key, label, defaultColor] of [['customBg', 'Custom page color', '#f7f8f4'], ['customFg', 'Custom text color', '#263d31']]) {
    const input = el('input');
    input.type = 'color';
    input.value = prefs[key] || defaultColor;
    input.oninput = () => {
      prefs[key] = input.value;
      previousTheme = undefined;
      prefs.theme = 'custom';
      applyAppearance();
      save();
    };
    field(advanced, label, input);
  }
  advanced.append(el('p', 'Custom text uses black or white when the selected colors have low contrast.', 'muted'));

  const mode = el('select');
  for (const [v, t] of [['paginated', 'Pages'], ['scrolled-doc', 'Continuous scroll']]) {
    const o = el('option', t);
    o.value = v;
    mode.append(o);
  }
  mode.value = prefs.flow;
  mode.onchange = () => {
    prefs.flow = mode.value;
    rendition?.flow(prefs.flow);
    for (const contents of rendition?.getContents() || []) updateReadingGestures(contents);
    if (current?.cfi) rendition?.display(current.cfi);
    save();
  };
  field(d, 'Reading mode', mode);

  const spread = el('select');
  for (const [v, t] of [['none', 'Single page'], ['auto', 'Automatic two-page spread']]) {
    const o = el('option', t);
    o.value = v;
    spread.append(o);
  }
  spread.value = prefs.spread || 'none';
  spread.onchange = () => {
    prefs.spread = spread.value;
    rendition?.spread(prefs.spread);
    save();
  };
  field(d, 'Page layout', spread);
  d.append(advanced);
  d.append(el('p', 'Your preferences and reading position are saved automatically.', 'muted'));
}

const appearanceBtn = $('#appearance');
if (appearanceBtn) appearanceBtn.onclick = appearance;

const tocBtn = $('#toc');
if (tocBtn) {
  tocBtn.onclick = async () => {
    const d = dialog('Chapters & bookmarks');
    d.className = 'stack';
    const jump = btn('Go to page or percentage', jumpPageDialog);
    d.append(jump);
    const tocBook = book;
    if (!tocBook) return;
    const nav = await tocBook.loaded.navigation;
    if (book !== tocBook || !$('#dialog')?.open || !jump.isConnected) return;
    const listContainer = el('div', undefined, 'toc-list');
    const indexStatus = el('p', 'Preparing chapter page ranges…', 'muted');
    indexStatus.setAttribute('role', 'status');
    const entries = getFlatToc(nav?.toc);
    const rows = entries.map(item => {
      const itemBtn = el('button', undefined, 'chapter-item');
      const main = el('div', undefined, 'chapter-main');
      if (item.depth > 0) main.style.paddingLeft = (item.depth * 18) + 'px';
      const badge = el('span', '● Current', 'chapter-badge');
      badge.setAttribute('aria-label', 'Current chapter');
      main.append(el('span', item.label, 'chapter-label'), badge);
      const pages = el('span', undefined, 'chapter-pages');
      itemBtn.append(main, pages);
      itemBtn.onclick = safe(() => jumpReading(item.href));
      listContainer.append(itemBtn);
      return { itemBtn, badge, pages };
    });
    function updateToc() {
      const ready = tocBook.leafLocationsReady && Boolean(tocBook.leafChapterPositions);
      indexStatus.hidden = ready || !entries.length;
      const chapters = ready ? getTocWithPages(tocBook, nav) : entries;
      const activeChapter = getActiveChapter(tocBook, nav, rendition?.currentLocation());
      chapters.forEach((item, i) => {
        const { itemBtn, badge, pages } = rows[i];
        const isCurrent = item.href === activeChapter?.href;
        itemBtn.classList.toggle('active', isCurrent);
        if (isCurrent) itemBtn.setAttribute('aria-current', 'true');
        else itemBtn.removeAttribute('aria-current');
        badge.hidden = !isCurrent;
        pages.textContent = item.pageRange || '';
        pages.hidden = !item.pageRange;
      });
    }
    listContainer.addEventListener('leaf:locations-ready', updateToc);
    updateToc();
    d.append(indexStatus, listContainer);
    d.append(el('h3', 'Your bookmarks'));
    const bms = annotations.filter(a => a.bookId === current.id && a.type === 'bookmark');
    if (!bms.length) {
      d.append(el('p', 'No bookmarks saved yet. Use the bookmark button while reading.', 'muted'));
    } else {
      bms.forEach(a => d.append(btn(a.text, safe(() => jumpReading(a.cfi)))));
    }
    setTimeout(() => {
      const activeEl = listContainer.querySelector('.chapter-item.active');
      activeEl?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }, 60);
  };
}

function paint(a) {
  try {
    rendition?.annotations.highlight(
      a.cfi,
      {},
      () => toast(a.note || a.text),
      'leaf-highlight',
      { 'fill': a.color || '#e2c86b', 'fill-opacity': '.35' }
    );
  } catch {}
}

async function addAnnotation(type) {
  if (!current) return;
  const cfi = type === 'bookmark' ? (selected?.cfi || current.cfi) : selected?.cfi;
  if (!cfi) return;

  if (type === 'note') {
    const textPassage = selected?.text || '';
    const d = dialog('Add note');
    d.className = 'stack';
    if (textPassage) {
      const q = el('blockquote', textPassage);
      q.style.fontStyle = 'italic';
      q.style.borderLeft = '3px solid var(--accent)';
      q.style.paddingLeft = '12px';
      q.style.margin = '0 0 12px';
      d.append(q);
    }
    const form = el('form');
    form.className = 'stack';
    form.append(el('label', 'Your reflection on this passage:'));
    const ta = el('textarea');
    ta.placeholder = 'Type your note here…';
    ta.required = true;
    form.append(ta);

    let chosenColor = '#e2c86b';
    const swatches = el('div', undefined, 'swatches');
    for (const color of ['#e2c86b', '#87bf83', '#7daed8', '#e49ab8', '#b49bd5', '#eab078']) {
      const b = btn('●', () => {
        chosenColor = color;
        swatches.querySelectorAll('button').forEach(x => x.style.transform = '');
        b.style.transform = 'scale(1.25)';
      });
      b.type = 'button';
      b.style.color = color;
      b.setAttribute('aria-label', 'Highlight color ' + color);
      swatches.append(b);
    }
    form.append(el('label', 'Highlight color:'), swatches);

    form.onsubmit = async e => {
      e.preventDefault();
      const note = ta.value.trim();
      const a = {
        id: uid(),
        bookId: current.id,
        cfi,
        text: textPassage || 'Note at ' + Math.round(current.progress || 0) + '%',
        type: 'note',
        note,
        created: Date.now(),
        color: chosenColor
      };
      annotations.push(a);
      paint(a);
      await save();
      $('#selection').hidden = true;
      $('#dialog')?.close();
      toast('Note saved');
    };
    const saveNote = btn('Save note', undefined, 'primary');
    saveNote.type = 'submit';
    form.append(saveNote);
    d.append(form);
    setTimeout(() => ta.focus(), 50);
    return;
  }

  if (type === 'bookmark' && annotations.some(a => a.type === 'bookmark' && a.bookId === current.id && a.cfi === cfi)) {
    toast('This location is already bookmarked.');
    return;
  }

  const a = {
    id: uid(),
    bookId: current.id,
    cfi,
    text: selected?.text || 'Bookmark at ' + Math.round(current.progress || 0) + '%',
    type,
    note: '',
    created: Date.now(),
    color: '#e2c86b'
  };
  annotations.push(a);
  if (type !== 'bookmark') paint(a);
  else updateBookmark();
  await save();
  $('#selection').hidden = true;
  toast(type === 'bookmark' ? 'Bookmark saved' : 'Passage saved');
}

function updateBookmark() {
  const marked = annotations.some(a => a.type === 'bookmark' && a.bookId === current?.id && a.cfi === current?.cfi);
  $('#bookmark').classList.toggle('marked', marked);
  $('#bookmark').title = marked ? 'Page bookmarked' : 'Bookmark this page';
}
const bookmarkBtn = $('#bookmark');
if (bookmarkBtn) bookmarkBtn.onclick = () => addAnnotation('bookmark');

// ==================== Text-to-Speech (TTS) Engine ====================
const ttsState = {
  playing: false,
  paused: false,
  chunks: [],
  chunkIndex: 0,
  voice: null,
  rate: 1,
  activeUtterance: null
};

function getTTSVoices() {
  if (!('speechSynthesis' in window)) return [];
  return window.speechSynthesis.getVoices() || [];
}

if ('speechSynthesis' in window) {
  window.speechSynthesis.onvoiceschanged = () => {
    // Voices cache loaded
  };
}

function splitTextToChunks(text) {
  if (!text) return [];
  const raw = text.replace(/[\r\n]+/g, ' ').replace(/\s+/g, ' ').trim();
  const matched = raw.match(/[^.!?\n]+[.!?\n]*/g);
  return matched ? matched.map(s => s.trim()).filter(Boolean) : [raw];
}

function stopTTS() {
  ttsState.playing = false;
  ttsState.paused = false;
  ttsState.chunks = [];
  ttsState.chunkIndex = 0;
  ttsState.activeUtterance = null;
  if ('speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

function playNextTTSChunk(onUpdate) {
  if (!ttsState.playing || ttsState.paused) return;
  if (ttsState.chunkIndex >= ttsState.chunks.length) {
    stopTTS();
    onUpdate?.('Completed reading.');
    toast('Finished reading aloud.');
    return;
  }

  const sentence = ttsState.chunks[ttsState.chunkIndex];
  onUpdate?.(sentence, ttsState.chunkIndex, ttsState.chunks.length);

  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(sentence);
  ttsState.activeUtterance = u;
  if (ttsState.voice) u.voice = ttsState.voice;
  u.rate = ttsState.rate || 1;

  u.onstart = () => { if (ttsState.activeUtterance === u) noteActivity(); };
  u.onend = () => {
    if (ttsState.activeUtterance !== u) return;
    if (!ttsState.playing || ttsState.paused) return;
    ttsState.chunkIndex++;
    playNextTTSChunk(onUpdate);
  };

  u.onerror = e => {
    if (ttsState.activeUtterance !== u) return;
    if (e.error === 'canceled' || e.error === 'interrupted') return;
    ttsState.chunkIndex++;
    playNextTTSChunk(onUpdate);
  };

  window.speechSynthesis.speak(u);
}

function openTTSDialog(initialText) {
  if (!('speechSynthesis' in window)) {
    toast('Text-to-Speech is not supported in this browser.');
    return;
  }

  const textToRead = initialText || getReaderVisibleText();
  if (!textToRead) {
    toast('No text available to read on this page.');
    return;
  }

  stopTTS();
  ttsState.chunks = splitTextToChunks(textToRead);
  ttsState.chunkIndex = 0;
  ttsState.playing = true;
  ttsState.paused = false;

  const d = dialog('Listen / Read aloud');
  d.className = 'tts-panel';

  const preview = el('div', ttsState.chunks[0] || 'Preparing audio…', 'tts-preview');
  const statusLine = el('p', `Sentence 1 of ${ttsState.chunks.length}`, 'muted');
  statusLine.style.fontSize = '12px';
  statusLine.style.textAlign = 'center';

  const controls = el('div', undefined, 'tts-controls');
  const prevBtn = btn('⏮', () => {
    if (ttsState.chunkIndex > 0) {
      ttsState.chunkIndex--;
      playNextTTSChunk(updateUI);
    }
  });
  prevBtn.setAttribute('aria-label', 'Previous sentence');

  const playPauseBtn = btn('⏸ Pause', () => {
    if (ttsState.paused) {
      ttsState.paused = false;
      ttsState.playing = true;
      playPauseBtn.textContent = '⏸ Pause';
      window.speechSynthesis.resume();
      if (!window.speechSynthesis.speaking) playNextTTSChunk(updateUI);
    } else {
      ttsState.paused = true;
      playPauseBtn.textContent = '▶ Play';
      window.speechSynthesis.pause();
    }
    syncReading();
  }, 'primary');

  const nextBtn = btn('⏭', () => {
    if (ttsState.chunkIndex < ttsState.chunks.length - 1) {
      ttsState.chunkIndex++;
      playNextTTSChunk(updateUI);
    }
  });
  nextBtn.setAttribute('aria-label', 'Next sentence');

  const stopBtn = btn('⏹ Stop', () => {
    stopTTS();
    $('#dialog')?.close();
  });
  stopBtn.setAttribute('aria-label', 'Stop reading');

  controls.append(prevBtn, playPauseBtn, nextBtn, stopBtn);

  // Voice selector
  const voices = getTTSVoices();
  const voiceSelect = el('select');
  voiceSelect.setAttribute('aria-label', 'Reading voice');
  const isTamil = current?.language === 'ta' || /[\u0B80-\u0BFF]/.test(textToRead);

  let defaultVoice = null;
  voices.forEach(v => {
    const opt = el('option', `${v.name} (${v.lang})`);
    opt.value = v.name;
    voiceSelect.append(opt);
    if (!defaultVoice) {
      if (isTamil && v.lang.startsWith('ta')) defaultVoice = v;
      else if (!isTamil && v.lang.startsWith('en')) defaultVoice = v;
    }
  });

  if (defaultVoice) {
    voiceSelect.value = defaultVoice.name;
    ttsState.voice = defaultVoice;
  } else if (voices[0]) {
    ttsState.voice = voices[0];
  }

  voiceSelect.onchange = () => {
    ttsState.voice = voices.find(v => v.name === voiceSelect.value) || null;
    if (ttsState.playing && !ttsState.paused) playNextTTSChunk(updateUI);
  };

  const speedSelect = el('select');
  speedSelect.setAttribute('aria-label', 'Reading speed');
  for (const [val, label] of [[0.75, '0.75x (Slow)'], [1, '1.0x (Normal)'], [1.25, '1.25x'], [1.5, '1.5x (Fast)'], [2, '2.0x']]) {
    const opt = el('option', label);
    opt.value = String(val);
    speedSelect.append(opt);
  }
  speedSelect.value = String(ttsState.rate || 1);
  speedSelect.onchange = () => {
    ttsState.rate = parseFloat(speedSelect.value) || 1;
    if (ttsState.playing && !ttsState.paused) playNextTTSChunk(updateUI);
  };

  const settingsRow = el('div', undefined, 'stack');
  field(settingsRow, 'Voice:', voiceSelect);
  field(settingsRow, 'Speed:', speedSelect);

  const timer = el('details');
  timer.append(el('summary','Sleep timer'), timerControl());
  d.append(preview, statusLine, controls, settingsRow, timer);
  updateTimer();
  syncReading();

  function updateUI(sentence, idx, total) {
    preview.textContent = sentence || '';
    if (idx !== undefined && total !== undefined) {
      statusLine.textContent = `Sentence ${idx + 1} of ${total}`;
    }
  }

  playNextTTSChunk(updateUI);
}

function getReaderVisibleText() {
  try {
    const contents = rendition?.getContents();
    if (contents && contents[0]?.document?.body) {
      const text = contents[0].document.body.innerText || contents[0].document.body.textContent;
      if (text?.trim()) return text.trim();
    }
  } catch {}
  return '';
}

const ttsTopBtn = $('#tts');
if (ttsTopBtn) ttsTopBtn.onclick = () => openTTSDialog(selected?.text || null);

// ==================== Dictionary & Translation ====================
function cleanWordForDictionary(text) {
  if (!text) return '';
  return text.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '').trim();
}

async function translate() {
  const text = (selected?.text || '').trim();
  if (!text) return;
  const d = dialog('Translate a passage');
  d.className = 'stack';

  const preview = el('p', text);
  preview.style.fontStyle = 'italic';
  d.append(preview);

  const target = el('select');
  target.setAttribute('aria-label', 'Translate into language');
  for (const [k, v] of Object.entries(langs)) {
    const o = el('option', v);
    o.value = k;
    target.append(o);
  }
  const isTamilText = /[\u0B80-\u0BFF]/.test(text) || current?.language === 'ta';
  target.value = isTamilText ? 'en' : (prefs.target || 'ta');
  field(d, 'Translate into:', target);

  const transResultBox = el('div', undefined, 'trans-box');
  transResultBox.hidden = true;
  d.append(transResultBox);

  const actionRow = el('div', undefined, 'swatches');
  const translateBtn = btn('Translate now', safe(async () => {
    translateBtn.textContent = 'Translating…';
    translateBtn.disabled = true;
    try {
      const srcLang = isTamilText ? 'ta' : 'en';
      const tgtLang = target.value;
      const res = await fetch(`https://api.mymemory.translated.net/get?q=${encodeURIComponent(text.slice(0, 500))}&langpair=${srcLang}|${tgtLang}`);
      if (!res.ok) throw new Error('Translation service unavailable. Please try again.');
      const json = await res.json();
      const translated = json?.responseData?.translatedText;
      if (!translated) throw new Error('Could not translate this passage.');

      transResultBox.hidden = false;
      transResultBox.replaceChildren();
      transResultBox.append(el('strong', `Translation (${langs[tgtLang] || tgtLang}):`), el('p', translated));

      const copyBtn = btn('Copy translation', async () => {
        await navigator.clipboard.writeText(translated);
        toast('Translation copied.');
      });
      const saveVocabBtn = btn('Save to vocabulary', async () => {
        vocabulary.push({
          id: uid(),
          word: text.slice(0, 50),
          definition: `[${langs[tgtLang]}]: ${translated}`,
          book: current?.title || 'Translation',
          created: Date.now()
        });
        await save();
        toast('Saved to vocabulary.');
      });
      transResultBox.append(el('div', undefined, 'swatches'));
      transResultBox.lastChild.append(copyBtn, saveVocabBtn);
      prefs.target = tgtLang;
      save();
    } catch (e) {
      transResultBox.hidden = false;
      transResultBox.replaceChildren(el('p', 'In-app translation error: ' + e.message, 'muted'));
    } finally {
      translateBtn.textContent = 'Translate now';
      translateBtn.disabled = false;
    }
  }), 'primary');

  const gTranslateBtn = btn('Open in Google Translate ↗', () => {
    prefs.target = target.value;
    save();
    window.open('https://translate.google.com/?sl=auto&tl=' + target.value + '&text=' + encodeURIComponent(text) + '&op=translate', '_blank', 'noopener,noreferrer');
  });

  actionRow.append(translateBtn, gTranslateBtn);
  d.append(actionRow);
}

async function dictionary() {
  const rawWord = (selected?.text || '').trim();
  const word = cleanWordForDictionary(rawWord);
  const d = dialog('Dictionary Lookup');
  d.className = 'stack';

  if (!word || word.split(/\s+/).length > 2) {
    d.append(
      el('h3', rawWord),
      el('p', 'Dictionary lookup works best for a single word. Would you like to translate this phrase instead?'),
      btn('Translate passage', () => { translate(); }, 'primary')
    );
    return;
  }

  d.append(el('h3', word));
  const defContainer = el('div', undefined, 'stack');
  d.append(defContainer);

  const lookupBtn = btn('Look up definition', safe(async () => {
    lookupBtn.textContent = 'Searching…';
    lookupBtn.disabled = true;
    try {
      const r = await fetch('https://api.dictionaryapi.dev/api/v2/entries/en/' + encodeURIComponent(word.toLowerCase()));
      if (!r.ok) {
        defContainer.replaceChildren(
          el('p', `No English definition found for "${word}".`, 'muted'),
          btn('Translate word instead', () => { translate(); }, 'primary')
        );
        return;
      }
      const data = await r.json();
      defContainer.replaceChildren();

      const entry = data[0];
      if (entry.phonetic || entry.phonetics?.length) {
        const phoneticBox = el('div', undefined, 'dict-phonetic');
        const phonText = entry.phonetic || entry.phonetics?.find(p => p.text)?.text || '';
        if (phonText) phoneticBox.append(el('span', phonText));
        const audioUrl = entry.phonetics?.find(p => p.audio)?.audio;
        if (audioUrl) {
          const playAudioBtn = btn('🔊 Listen', () => {
            const audio = new Audio(audioUrl);
            audio.play().catch(() => toast('Unable to play audio pronunciation.'));
          });
          phoneticBox.append(playAudioBtn);
        }
        defContainer.append(phoneticBox);
      }

      let primaryDefinition = '';
      if (entry.meanings?.length) {
        const list = el('div', undefined, 'dict-def-list');
        for (const m of entry.meanings.slice(0, 3)) {
          const item = el('div', undefined, 'dict-def-item');
          item.append(el('strong', m.partOfSpeech || 'definition'));
          const subList = el('ul');
          subList.style.margin = '4px 0 0 16px';
          subList.style.padding = '0';
          for (const d of (m.definitions || []).slice(0, 2)) {
            if (!primaryDefinition) primaryDefinition = d.definition;
            subList.append(el('li', d.definition));
          }
          item.append(subList);
          list.append(item);
        }
        defContainer.append(list);
      }

      defContainer.append(btn('Save to vocabulary', async () => {
        vocabulary.push({
          id: uid(),
          word,
          definition: primaryDefinition || 'Saved word',
          book: current?.title || 'Dictionary',
          created: Date.now()
        });
        await save();
        toast('Word saved to vocabulary.');
      }, 'primary'));
    } catch (e) {
      defContainer.replaceChildren(el('p', 'Dictionary network error: ' + e.message, 'muted'));
    } finally {
      lookupBtn.textContent = 'Look up definition';
      lookupBtn.disabled = false;
    }
  }), 'primary');

  d.append(lookupBtn);
  lookupBtn.click();
}

const selectionMore = $('#selection-more');
function setSelectionExpanded(expanded) {
  $('#selection').classList.toggle('expanded', expanded);
  selectionMore.setAttribute('aria-expanded', String(expanded));
  selectionMore.textContent = expanded ? 'Less' : 'More';
}
selectionMore.onclick = () => setSelectionExpanded(selectionMore.getAttribute('aria-expanded') !== 'true');

document.querySelectorAll('[data-selection]').forEach(b => b.onclick = safe(async () => {
  const action = b.dataset.selection;
  if (action === 'bookmark') await addAnnotation('bookmark');
  if (action === 'share') {
    if (navigator.share) {
      await navigator.share({ title: current?.title || 'Leaf Reader', text: selected.text });
    } else {
      await navigator.clipboard.writeText(selected.text);
      toast('Passage copied for sharing.');
    }
  }
  if (action === 'search') {
    const text = selected.text;
    $('#search-book')?.click();
    const searchInput = $('#dialog-body input');
    if (searchInput) {
      searchInput.value = text.slice(0, searchInput.maxLength);
      searchInput.form?.requestSubmit();
    }
  }
  if (action === 'copy') {
    await navigator.clipboard.writeText(selected.text);
    toast('Copied to clipboard.');
  }
  if (action === 'highlight') await addAnnotation('highlight');
  if (action === 'note') await addAnnotation('note');
  if (action === 'translate') translate();
  if (action === 'dictionary') dictionary();
  if (action === 'speak') openTTSDialog(selected.text);
}));

$('#search-book').onclick = () => {
  const opened = book;
  if (!opened || !rendition) return;
  showBookSearch(dialog('Search this book'), opened, rendition.currentLocation()?.start?.index,
    safe(jumpReading), () => book === opened && $('#dialog').open);
};

function studyCards(items) {
  const deck = [...items];
  const d = dialog('Vocabulary practice');
  d.className = 'stack study';
  let position = 0;
  function show() {
    const item = deck[position];
    if (!item) {
      d.replaceChildren(el('h3', 'Practice complete'), el('p', items.length + ' words reviewed.'),
        btn('Done', () => $('#dialog').close(), 'primary'));
      return;
    }
    const reveal = btn('Show meaning', () => {
      const again = btn('Review again', () => { deck.push(item); position++; show(); });
      reveal.replaceWith(el('p', item.definition, 'definition'), again,
        btn('Got it', () => { position++; show(); }, 'primary'));
      again.focus();
    }, 'primary');
    const progress = el('p', (deck.length - position) + ' left · ' + (item.book || 'Vocabulary'), 'muted');
    progress.setAttribute('role', 'status');
    d.replaceChildren(progress, el('h2', item.word), reveal);
    reveal.focus();
  }
  show();
}

function savedPage(c) {
  const isV = view === 'vocabulary';
  const items = isV ? vocabulary : annotations;
  c.append(el('h1', isV ? 'Words worth keeping.' : 'Your thoughts, between the lines.'),
    el('p', isV ? 'Review saved words and translations.' : 'Highlights, notes and bookmarks.', 'subtitle'));
  if (!items.length) {
    c.append(el('div', isV ? 'Select a word while reading, then choose Dictionary or Translate.' : 'Select a passage to highlight it or add a note.', 'empty'));
    return;
  }
  const titles = new Map(books.map(b => [b.id, b.title]));
  const titleFor = a => isV ? a.book || 'Book' : titles.get(a.bookId) || 'Book';
  const sourceFor = a => isV ? titleFor(a) : a.bookId;
  const sources = new Map(items.map(a => [sourceFor(a), titleFor(a)]));
  const controls = el('div', undefined, 'saved-tools');
  const search = el('input');
  search.type = 'search';
  search.placeholder = isV ? 'Search words and meanings' : 'Search saved passages';
  search.setAttribute('aria-label', search.placeholder);
  search.oninput = draw;
  const source = selectControl('Source book', [['','All books'], ...sources], '', draw);
  const type = selectControl('Type', [['','All types'],['note','Notes'],['highlight','Highlights'],['bookmark','Bookmarks']], '', draw);
  controls.append(search, source);
  if (!isV) controls.append(type);
  const results = el('div', undefined, 'saved-results');
  const actions = el('div', undefined, 'saved-actions');
  const count = el('span', undefined, 'muted');
  count.setAttribute('role','status');
  c.append(controls, actions, results);

  function draw() {
    const matches = searchFor(search.value);
    const visible = items.filter(a => (!source.value || sourceFor(a) === source.value) &&
      (!type.value || (type.value === 'note' ? a.note || a.type === 'note' : a.type === type.value)) &&
      matches([titleFor(a), a.word, a.text, a.note, a.definition])).sort((a,b) => (b.created || 0) - (a.created || 0));
    count.textContent = visible.length + ' of ' + items.length;
    actions.replaceChildren(count);
    results.replaceChildren();
    if (!visible.length) {
      results.append(el('p', 'No matches. Try a different book or search phrase.', 'empty'));
      return;
    }
    if (isV) actions.append(btn('Practice', () => studyCards(visible), 'primary'));
    actions.append(btn('Export', () => {
      const d = dialog('Export ' + visible.length + (isV ? ' words' : ' entries'));
      d.className = 'stack';
      const name = 'leaf-' + view;
      d.append(el('p', 'Only the current results will be exported.'),
        btn('Markdown (.md)', () => download(markdown(visible, titleFor, isV), name + '.md', 'text/markdown;charset=utf-8')),
        btn('JSON (.json)', () => download(JSON.stringify(visible, null, 2), name + '.json')));
    }));
    for (const a of visible) {
      const card = el('article', undefined, 'card saved-entry');
      card.append(el('small', titleFor(a)), el('h3', isV ? a.word : (a.type || 'annotation').toUpperCase()),
        el('p', isV ? a.definition : a.text));
      if (a.note) card.append(el('p', a.note, 'reflection'));
      if (!isV) {
        card.append(btn('Go to passage', () => {
          const b = books.find(b => b.id === a.bookId);
          if (b) return enterReader(b, a.cfi);
        }), btn('Edit note', () => {
          promptDialog('Edit note', 'Note', a.note || '', note => {
            a.note = note;
            save();
            draw();
          });
        }));
        if (a.type !== 'bookmark') {
          const colors = el('div', undefined, 'swatches');
          for (const color of ['#e2c86b','#87bf83','#7daed8','#e49ab8','#b49bd5','#eab078']) {
            const swatch = btn('●', () => {
              a.color = color;
              save();
              draw();
            });
            swatch.style.color = color;
            swatch.setAttribute('aria-label', 'Highlight color ' + color);
            swatch.setAttribute('aria-pressed', String(a.color === color));
            colors.append(swatch);
          }
          const chooser = el('details');
          chooser.append(el('summary', 'Highlight color'), colors);
          card.append(chooser);
        }
      }
      card.append(btn('Delete', safe(async () => {
        if (!confirm('Delete this ' + (isV ? 'word' : 'item') + '?')) return;
        items.splice(items.indexOf(a), 1);
        await save();
        if (!items.length) return render();
        if (!items.some(item => sourceFor(item) === sourceFor(a))) {
          for (const option of [...source.options]) if (option.value === sourceFor(a)) option.remove();
        }
        draw();
      }), 'delete-entry'));
      results.append(card);
    }
  }
  draw();
}

function updateGoal() {
  const today = readingHistory(sessions).today;
  const goal = $('#daily-goal');
  const label = Math.floor(today / 60) + ' / ' + prefs.goal + ' min';
  goal.setAttribute('aria-label', 'Daily goal, ' + label + '. Open reading insights');
  goal.style.setProperty('--goal', Math.min(100, today / (prefs.goal * 60) * 100) + '%');
  goal.replaceChildren(el('span', 'Daily goal'), label);
  $('#daily-goal').classList.toggle('achieved', today >= prefs.goal * 60);
}

function goalEditor() {
  const d = dialog('Daily reading goal');
  d.className = 'stack';
  const form = el('form', undefined, 'stack');
  const input = el('input');
  input.type = 'number';
  input.min = 1;
  input.max = 240;
  input.required = true;
  input.value = prefs.goal;
  field(form, 'Minutes per day', input);
  const submit = btn('Save goal', null, 'primary');
  submit.type = 'submit';
  form.append(submit);
  form.onsubmit = safe(async e => {
    e.preventDefault();
    prefs.goal = input.valueAsNumber;
    await save();
    $('#dialog').close();
    render();
  });
  d.append(form);
  input.focus();
}

function stats(c) {
  const {total, streak, days, perBook, today} = readingHistory(sessions);
  c.append(el('h1', 'Reading insights'), el('p', 'Read for at least one minute a day to keep your streak.', 'subtitle'));
  const goal = el('div', undefined, 'card goal-card');
  const bar = el('progress');
  bar.max = prefs.goal * 60;
  bar.value = today;
  bar.setAttribute('aria-label', 'Daily reading goal');
  goal.append(el('h2', today >= bar.max ? 'Daily goal reached' : 'Today’s reading'),
    btn('Edit goal', goalEditor), bar, el('span', duration(today) + ' of ' + prefs.goal + ' min'));
  c.append(goal);
  const row = el('div', undefined, 'stats');
  for (const [val, label] of [
    [String(books.filter(b => !b.demo).length), 'Imported books'],
    [String(books.filter(b => b.completed).length), 'Completed'],
    [duration(total), 'Time read'],
    [streak + (streak === 1 ? ' day' : ' days'), 'Current streak']
  ]) {
    const box = el('div', undefined, 'card');
    box.append(el('strong', val), el('span', label));
    row.append(box);
  }
  c.append(row);
  const tabs = el('div', undefined, 'tabs');
  for (const [key, name] of [['daily','14 days'], ['weekly','8 weeks'], ['monthly','6 months']]) {
    const tab = btn(name, () => { statsPeriod = key; render(); $('.tabs .active').focus(); }, statsPeriod === key ? 'active' : '');
    tab.setAttribute('aria-pressed', String(statsPeriod === key));
    tabs.append(tab);
  }
  c.append(tabs);
  const rows = periods(days, statsPeriod);
  const max = Math.max(1, ...rows.map(([,seconds]) => seconds));
  const chart = el('div', undefined, 'card history');
  chart.append(el('h2', duration(rows.reduce((n, [,sec]) => n + sec, 0)) + ' this period'));
  for (const [key, seconds] of rows.reverse()) {
    const label = (statsPeriod === 'weekly' ? 'Week of ' : '') + key;
    const line = el('div', undefined, 'chart-bar-row');
    const progress = el('progress');
    progress.max = max;
    progress.value = seconds;
    progress.setAttribute('aria-label', label + ' · ' + duration(seconds));
    line.append(el('span', label), progress, el('strong', duration(seconds)));
    chart.append(line);
  }
  c.append(chart);
  const active = books.filter(b => perBook.has(b.id)).sort((a,b) => perBook.get(b.id) - perBook.get(a.id));
  if (active.length) c.append(el('h2', 'All-time reading by book'));
  for (const b of active) {
    const card = el('div', undefined, 'card');
    card.append(el('h3', b.title), el('p', duration(perBook.get(b.id)) + ' · ' + Math.round(b.progress || 0) + '% read', 'muted'),
      btn('Open book', () => enterReader(b)));
    c.append(card);
  }
}

function restorePreferences(prefs, restored = {}) {
  if (!restored || typeof restored !== 'object') return;
  const ranges = {
    goal: [1, 240],
    size: [12, 32],
    line: [1.2, 2.4],
    width: [360, 1100],
    weight: [300, 700],
    letter: [0, 3],
    word: [0, 8],
    paragraph: [0, 3],
    margin: [8, 70]
  };
  for (const [key, [min, max]] of Object.entries(ranges)) {
    const value = restored[key];
    if (typeof value === 'number' && Number.isFinite(value)) prefs[key] = Math.max(min, Math.min(max, value));
  }
  if (typeof restored.list === 'boolean') prefs.list = restored.list;
  if (Number.isFinite(restored.goal)) prefs.goal = Math.round(prefs.goal);
  const allowed = {
    sort: ['recent','title','author','progress','opened'],
    font: ['Georgia', 'Arial', 'Times New Roman', 'serif', 'sans-serif'],
    target: Object.keys(langs),
    spread: ['none', 'auto'],
    align: ['left', 'justify', 'center'],
    theme: [...Object.keys(palettes), 'custom'],
    flow: ['paginated', 'scrolled-doc']
  };
  for (const [key, values] of Object.entries(allowed)) {
    if (values.includes(restored[key])) prefs[key] = restored[key];
  }
  for (const key of ['customBg', 'customFg']) {
    if (typeof restored[key] === 'string' && /^#[0-9a-f]{6}$/i.test(restored[key])) prefs[key] = restored[key];
  }
}

function settingsPage(c) {
  c.append(
    el('h1', 'A reader that feels like you.'),
    el('p', 'Simple defaults. Room to make it your own.', 'subtitle')
  );

  const box = el('div', undefined, 'card');
  box.append(
    el('h2', 'Reading preferences'),
    el('p', 'Choose your typeface, page color, and reading rhythm.'),
    btn('Customize appearance', appearance, 'primary')
  );
  c.append(box);

  const localBooks = el('div', undefined, 'card');
  localBooks.append(el('h2', 'Offline library'),
    el('p', books.filter(b => !b.demo).length + ' imports · ' + downloads.size + ' saved catalogue books'),
    el('p', 'Choose Save offline from a book’s ••• menu. Offline copies stay in this browser and can be downloaded again after restoring a backup.'),
    btn('View offline books', () => {
      showShelf('library');
      filter = 'offline';
      render();
    }), btn('Daily goal · ' + prefs.goal + ' min', goalEditor));
  c.append(localBooks);

  const installCard = el('div', undefined, 'card');
  const installed = isInstalledApp();
  installCard.append(
    el('h2', installed ? 'Leaf Reader is installed' : 'Install Leaf Reader'),
    el('p', installed
      ? 'You are using Leaf Reader as an app. Your library remains stored on this device.'
      : 'Add Leaf Reader to your home screen or desktop for a full-screen app experience and quicker access.')
  );
  if (!installed) {
    installCard.append(btn('Install app', safe(async () => {
      if (deferredInstallPrompt) {
        deferredInstallPrompt.prompt();
        await deferredInstallPrompt.userChoice;
        deferredInstallPrompt = null;
        render();
        return;
      }
      const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
      toast(isIOS
        ? 'In Safari, tap Share, then Add to Home Screen.'
        : 'Open your browser menu and choose Install app or Add to Home screen.');
    }), 'primary'));
  }
  c.append(installCard);

  const backup = el('div', undefined, 'card');
  backup.append(
    el('h2', 'Your library, safely backed up'),
    el('p', 'Export a ZIP with EPUB files, reading positions, notes, vocabulary, and settings. Keep a copy before clearing browser data.'),
    btn('Export full backup', safe(async () => {
      toast('Preparing backup…');
      const z = new JSZip();
      z.file('leaf.json', JSON.stringify({ version: 1, books, annotations, vocabulary, sessions, prefs }));
      for (const b of books.filter(b => !b.demo)) {
        const data = await get(b.id);
        if (data) z.file('books/' + b.id + '.epub', data);
      }
      const blob = await z.generateAsync({ type: 'blob' });
      download(blob, 'leaf-backup.zip', 'application/zip');
      toast('Backup ready');
    }), 'primary')
  );

  const file = el('input');
  file.type = 'file';
  file.accept = '.zip';
  file.hidden = true;
  file.onchange = safe(async () => {
    const rawFile = file.files[0];
    if (!rawFile) return;
    file.value = '';
    const z = await JSZip.loadAsync(rawFile);

    // ZIP bomb protection
    const unpacked = Object.values(z.files).reduce((n, f) => n + (f._data?.uncompressedSize || 0), 0);
    if (unpacked > 350 * 1024 * 1024 || Object.keys(z.files).length > 15000) {
      throw Error('This backup exceeds safe archive limits.');
    }

    // ZIP slip path traversal protection
    for (const name of Object.keys(z.files)) {
      if (name.includes('..') || name.startsWith('/') || name.startsWith('\\')) {
        throw Error('Backup contains unsafe file paths.');
      }
    }

    const entry = z.file('leaf.json');
    if (!entry) throw Error('This is not a Leaf backup.');
    const data = JSON.parse(await entry.async('string'));
    if (data.version !== 1 || !Array.isArray(data.books) || !Array.isArray(data.annotations) || !Array.isArray(data.vocabulary) || !Array.isArray(data.sessions)) {
      throw Error('Invalid backup structure.');
    }

    for (const entry of data.vocabulary) {
      if (typeof entry?.id !== 'string' || typeof entry.word !== 'string' || typeof entry.definition !== 'string' ||
          (entry.book != null && typeof entry.book !== 'string')) throw Error('Invalid vocabulary record.');
    }
    for (const session of data.sessions) {
      if (typeof session?.id !== 'string' || typeof session.day !== 'string' || !Number.isFinite(session.seconds) || session.seconds < 0) {
        throw Error('Invalid reading session.');
      }
    }
    const backupIds = new Set();
    for (const b of data.books) {
      if (typeof b?.id !== 'string' || b.id === 'meta' || backupIds.has(b.id) || !/^[a-zA-Z0-9_-]+$/.test(b.id) || typeof b.title !== 'string' || typeof b.author !== 'string' || !Number.isFinite(b.added)) {
        throw Error('Invalid book data.');
      }
      backupIds.add(b.id);
      if (['collection', 'category', 'language', 'cfi', 'chapter'].some(key => b[key] != null && typeof b[key] !== 'string')) {
        throw Error('Invalid book metadata.');
      }
      if (b.cover && typeof b.cover === 'string' && !/^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(b.cover)) {
        b.cover = null;
      }
      if (b.demo && !demos.some(x => x.id === b.id && x.path === b.path)) throw Error('Unknown sample book.');
      if (!b.demo && !z.file('books/' + b.id + '.epub')) throw Error('Backup is missing a book.');
    }
    for (const a of data.annotations) {
      if (typeof a.id !== 'string' || typeof a.cfi !== 'string' || typeof a.text !== 'string') throw Error('Invalid annotation.');
    }
    if (!confirm('Merge this backup into your library? Existing records will be kept.')) return;

    const idMap = new Map();
    for (const b of data.books) {
      const existing = books.find(x => x.id === b.id || (b.hash && x.hash === b.hash));
      if (existing) {
        // A fresh device already has catalogue entries. Only fill missing state.
        if (existing.demo && b.demo) {
          if (!existing.opened && existing.completed === undefined) {
            for (const key of ['opened', 'cfi', 'chapter', 'progress', 'completed']) {
              if (b[key] !== undefined) existing[key] = b[key];
            }
          }
          for (const key of ['favorite', 'later', 'collection']) {
            if (existing[key] === undefined && b[key] !== undefined) existing[key] = b[key];
          }
        }
        idMap.set(b.id, existing.id);
        continue;
      }
      if (!b.demo) await put(b.id, await z.file('books/' + b.id + '.epub').async('arraybuffer'));
      books.push(b);
      idMap.set(b.id, b.id);
    }
    for (const a of data.annotations) {
      const bookId = idMap.get(a.bookId) || a.bookId;
      if (books.some(b => b.id === bookId) && !annotations.some(x => x.id === a.id)) annotations.push({...a, bookId});
    }
    for (const v of data.vocabulary) if (!vocabulary.some(x => x.id === v.id)) vocabulary.push(v);
    for (const session of data.sessions) {
      const bookId = idMap.get(session.bookId) || session.bookId;
      if (books.some(b => b.id === bookId) && !sessions.some(x => x.id === session.id)) sessions.push({...session, bookId});
    }
    restorePreferences(prefs, data.prefs);
    await save();
    previousTheme = undefined;
    list = prefs.list;
    sort = prefs.sort;
    applyAppearance();
    render();
    toast('Backup restored');
  });

  backup.append(btn('Restore backup', () => file.click()), file);
  c.append(backup);

  const local = el('div', undefined, 'card');
  local.append(
    el('h2', 'Private by design'),
    el('p', 'Books and annotations stay in this browser. Translation and dictionary requests require an explicit click. For offline reading, import an EPUB or choose Save offline before disconnecting.'),
    btn('Request persistent storage', safe(async () => toast(await navigator.storage?.persist?.() ? 'Persistent storage enabled.' : 'Your browser manages storage automatically. Keep regular backups.')))
  );
  c.append(local);

  const storageCard = el('div', undefined, 'card');
  const status = el('p', 'Checking browser storage…');
  status.setAttribute('role', 'status');
  const refreshStorage = async () => {
    const summary = await storageSummary(navigator.storage);
    const mb = bytes => (bytes / (1024 * 1024)).toFixed(1) + ' MiB';
    status.textContent = summary
      ? mb(summary.usage) + ' used · ' + mb(summary.available) + ' estimated available'
      : 'Storage estimates are unavailable in this browser.';
  };
  storageCard.append(el('h2', 'Browser storage'),
    el('p', 'Approximate usage for this website, including offline caches. Available space is an estimate, not a guarantee.'),
    status, btn('Refresh storage estimate', refreshStorage));
  c.append(storageCard);
  refreshStorage();
}

function keys(e) {
  if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.isComposing) return;
  if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || e.target.isContentEditable || $('#dialog')?.open) return;
  if (!current) {
    if (e.key === '/' && $('.tools input, .saved-tools input')) {
      e.preventDefault();
      $('.tools input, .saved-tools input').focus();
    }
    return;
  }
  if (e.key === ' ' && e.target.closest?.('button, a, summary')) return;
  if (e.key === 'ArrowRight' || (e.key === ' ' && !e.shiftKey) || e.key === 'PageDown') {
    e.preventDefault();
    rendition?.next();
  }
  if (e.key === 'ArrowLeft' || (e.key === ' ' && e.shiftKey) || e.key === 'PageUp') {
    e.preventDefault();
    rendition?.prev();
  }
  if (e.key === 'Escape') {
    expandTools(false);
    $('#selection').hidden = true;
  }
  if (e.key.toLowerCase() === 't') $('#toc')?.click();
  if (e.key.toLowerCase() === 's') { $('#search-book')?.click(); e.preventDefault(); }
  if (e.key.toLowerCase() === 'b') $('#bookmark')?.click();
  if (e.key.toLowerCase() === 'f') $('#focus')?.click();
  if (e.key.toLowerCase() === 'g') { e.preventDefault(); jumpPageDialog(); }
  if (e.key.toLowerCase() === 'l') { e.preventDefault(); openTTSDialog(selected?.text || null); }
  noteActivity();
}

document.addEventListener('keydown', keys);
document.addEventListener('pointerdown', () => { noteActivity(); });

// Charge only elapsed foreground reading time. Flush short sessions on close,
// backgrounding and dialogs, and split any tick that crosses local midnight.
let lastReadingTick = 0;
function flushReading(now = Date.now()) {
  if (!lastReadingTick || !current) return;
  let start = lastReadingTick;
  const end = Math.min(now, activity + 120000);
  lastReadingTick = now;
  if (end <= start) return;
  while (start < end) {
    const date = new Date(start);
    const day = dayKey(date);
    const next = Math.min(end, date.setHours(24, 0, 0, 0));
    let record = sessions.find(s => s.day === day && s.bookId === current.id);
    if (!record) {
      record = {id: uid(), day, bookId: current.id, seconds: 0};
      sessions.push(record);
    }
    record.seconds += (next - start) / 1000;
    start = next;
  }
  save();
}

function syncReading() {
  flushReading();
  lastReadingTick = current && rendition && !firstDisplay && !document.hidden &&
    (!$('#dialog').open || ($('#dialog-body').classList.contains('tts-panel') && ttsState.playing && !ttsState.paused))
    ? Date.now() : 0;
}
document.addEventListener('visibilitychange', () => {
  syncReading();
  if (!document.hidden) {
    if (sleepDeadline) updateTimer();
    if (!current) updateGoal();
  }
});
window.addEventListener('pagehide', () => { flushReading(); lastReadingTick = 0; });
window.addEventListener('pageshow', () => syncReading());
$('#dialog').addEventListener('close', syncReading);
setInterval(syncReading, 15000);

try {
  const [data, local] = await Promise.all([get('meta'), downloadedIds().catch(() => new Set())]);
  downloads = local;
  if (data) {
    books = data.books || [];
    annotations = data.annotations || [];
    vocabulary = data.vocabulary || [];
    sessions = data.sessions || [];
    prefs = { ...prefs, ...data.prefs };
    let catalogueUpdated = false;
    const byId = new Map(books.map(b => [b.id, b]));
    for (const d of demos) {
      const existing = byId.get(d.id);
      if (existing) {
        if (existing.path !== d.path || existing.category !== d.category) {
          existing.path = d.path;
          existing.category = d.category;
          catalogueUpdated = true;
        }
      } else if (!localStorage.getItem('removed_' + d.id)) {
        books.push({ ...d });
        catalogueUpdated = true;
      }
    }
    if (catalogueUpdated) await save();
  } else {
    books = demos.map(b => ({ ...b }));
    if (matchMedia('(prefers-color-scheme: dark)').matches) prefs.theme = 'dark';
    await save();
  }
  list = prefs.list;
  sort = prefs.sort;
  applyAppearance();
  const route = currentRoute();
  if (route) await restoreRoute(route);
  else {
    writeRoute(shelfRoute(), true);
    render();
  }
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => toast('Offline setup failed. Reading is still available online.'));
  }
} catch (e) {
  $('#content')?.append(
    el('h1', 'Storage is unavailable.'),
    el('p', 'Allow browser storage and reload to keep your books safely on this device.')
  );
}
