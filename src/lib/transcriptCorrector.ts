import type { Language } from '@/types/echo';

export interface TranscriptFix {
  from: string;
  to: string;
}

export interface AutoCorrectionResult {
  correctedText: string;
  fixes: TranscriptFix[];
}

interface CorrectionRule {
  pattern: RegExp;
  replacement: string;
}

const PHONETIC_RULES: CorrectionRule[] = [
  // Multi-word terms first so compound technical concepts match before single tokens
  // Diagram, presentation & real-time classroom terms
  { pattern: /\b(flocar|flo\s*car|flow\s*cat|flocat|pelo\s*cat|flokart|plo\s*chart|flochart|flow\s*chart|flo\s*chart|flosart|flokar|flowcart|flo\s*cart)\b/gi, replacement: 'flowchart' },
  { pattern: /\b(ril\s*taim|real\s*time|rill\s*time|riltime|riel\s*taim|realtime)\b/gi, replacement: 'real-time' },
  { pattern: /\b(slaid|slait|selait|slayd|slayt)\b/gi, replacement: 'slide' },
  { pattern: /\b(mermet|mermeid|mer\s*maid|murmaid)\b/gi, replacement: 'Mermaid' },
  { pattern: /\b(hailait|hai\s*lait|haylait)\b/gi, replacement: 'highlight' },

  // Algorithms & Data Structures (multi-word)
  { pattern: /\b(binari\s*tri|baineri\s*tri|binary\s*three|bainari\s*tri|baineri\s*tree|binari\s*tree)\b/gi, replacement: 'binary tree' },
  { pattern: /\b(binari\s*serch|baineri\s*serch|binary\s*sers|binari\s*sers)\b/gi, replacement: 'binary search' },
  { pattern: /\b(prayoriti\s*kiu|priority\s*kyu|prioriti\s*kiu|prioriti\s*kyu|prayoriti\s*kyu)\b/gi, replacement: 'priority queue' },
  { pattern: /\b(ling\s*lis|linglis|linked\s*lis|lingked\s*list|lingkit\s*list)\b/gi, replacement: 'linked list' },
  { pattern: /\b(hes\s*mep|has\s*map|hesmap|hesh\s*map|hes\s*map)\b/gi, replacement: 'hash map' },
  { pattern: /\b(hes\s*tebel|has\s*tabel|hesh\s*table|hes\s*table)\b/gi, replacement: 'hash table' },
  { pattern: /\b(min\s*hip|minhip)\b/gi, replacement: 'min-heap' },
  { pattern: /\b(maks\s*hip|max\s*hip|maxhip)\b/gi, replacement: 'max-heap' },
  { pattern: /\b(big\s*o|big\s*oh|bigo)\b/gi, replacement: 'Big-O' },
  { pattern: /\b(belman\s*for[dt]|bellman\s*fort|belmen\s*ford)\b/gi, replacement: 'Bellman-Ford' },
  { pattern: /\b(floit\s*warsal|floyd\s*warsal|floid\s*warshal)\b/gi, replacement: 'Floyd-Warshall' },
  { pattern: /\b(dainemik\s*programing|dinamik\s*programing|dynamic\s*programing)\b/gi, replacement: 'dynamic programming' },
  { pattern: /\b(bret\s*fers\s*sers|bredth\s*first\s*search|bret\s*first\s*search)\b/gi, replacement: 'breadth-first search' },
  { pattern: /\b(dep\s*fers\s*sers|dept\s*first\s*search|def\s*first\s*search)\b/gi, replacement: 'depth-first search' },
  { pattern: /\b(merj\s*sort|merje\s*sort|mert\s*sort)\b/gi, replacement: 'merge sort' },
  { pattern: /\b(kwik\s*sort|kuik\s*sort|quik\s*sort)\b/gi, replacement: 'quick sort' },
  { pattern: /\b(babel\s*sort|bapel\s*sort|buble\s*sort)\b/gi, replacement: 'bubble sort' },

  // Algorithms & Data Structures (single-word)
  { pattern: /\b(dikstra|jikstra|dijekstra|dykstra|dijkstra|deikstra|dixtra|dyekstra|dajkstra)\b/gi, replacement: 'Dijkstra' },
  { pattern: /\b(kruskel|kraskal|kruskall)\b/gi, replacement: 'Kruskal' },
  { pattern: /\b(algoritm|algoritem|algorithem)\b/gi, replacement: 'algorithm' },
  { pattern: /\b(aray|arei|erey|eray)\b/gi, replacement: 'array' },
  { pattern: /\b(kiu|kyu|kyuu)\b/gi, replacement: 'queue' },
  { pattern: /\b(stek|stak)\b/gi, replacement: 'stack' },
  { pattern: /\b(rekursif|rekursiv|rekarsif)\b/gi, replacement: 'rekursif' },
  { pattern: /\b(rikersyen|rekersyen|rikursion)\b/gi, replacement: 'recursion' },
  { pattern: /\b(memoisesyen|memoisasion)\b/gi, replacement: 'memoization' },
  { pattern: /\b(bektreking|bek\s*treking|back\s*treking|bektraking)\b/gi, replacement: 'backtracking' },
  { pattern: /\b(traversel|trafersal|trapersal)\b/gi, replacement: 'traversal' },
  { pattern: /\b(gridi|griddy|gredi)\b/gi, replacement: 'greedy' },
  { pattern: /\b(grif|graf)\b/gi, replacement: 'graf' },
  { pattern: /\b(noud|nods?)\b/gi, replacement: 'node' },

  // AI, Machine Learning & Data Science
  { pattern: /\b(mesin\s*lerning|machine\s*larning|mesin\s*larning|masin\s*lerning)\b/gi, replacement: 'machine learning' },
  { pattern: /\b(dip\s*lerning|dip\s*larning|deep\s*larning)\b/gi, replacement: 'deep learning' },
  { pattern: /\b(nyural\s*netwok|neural\s*netwek|nyural\s*netwek|nural\s*network|nyurel\s*network)\b/gi, replacement: 'neural network' },
  { pattern: /\b(gradien\s*disen|gradient\s*disen|gredien\s*desen|gradien\s*desent|gradient\s*desent)\b/gi, replacement: 'gradient descent' },
  { pattern: /\b(bekpropagasi|bek\s*propagasi|bekprop|back\s*propagation|bek\s*propageisen|backpropagetion|bekpropageisen|bekpropagasyon|bakpropagasi)\b/gi, replacement: 'backpropagation' },
  { pattern: /\b(overfiting|oferfiting|over\s*fiting|ofer\s*fiting|over\s*fitting)\b/gi, replacement: 'overfitting' },
  { pattern: /\b(underfiting|anderfiting|under\s*fiting|under\s*fitting)\b/gi, replacement: 'underfitting' },
  { pattern: /\b(haiperparameter|haiper\s*parameter|hyper\s*parameter)\b/gi, replacement: 'hyperparameter' },
  { pattern: /\b(transpormer|transfomer|tranformer)\b/gi, replacement: 'transformer' },
  { pattern: /\b(embeding|imbeding)\b/gi, replacement: 'embedding' },
  { pattern: /\b(tokenisesyen|tokenisasion|tokenaiseyen)\b/gi, replacement: 'tokenization' },
  { pattern: /\b(regresyen|rigresion|regresion)\b/gi, replacement: 'regression' },
  { pattern: /\b(klasifikasyen|klasifikeisen|clasification)\b/gi, replacement: 'classification' },
  { pattern: /\b(klastering|klustering|clastering)\b/gi, replacement: 'clustering' },
  { pattern: /\b(konvolusyen|convolusion)\b/gi, replacement: 'convolution' },
  { pattern: /\b(epok|ipok)\b/gi, replacement: 'epoch' },
  { pattern: /\b(tenser|tensore)\b/gi, replacement: 'tensor' },

  // OOP & Software Engineering
  { pattern: /\b(dependensi\s*injeksion|dependency\s*injeksion|dependensi\s*injeksyen)\b/gi, replacement: 'dependency injection' },
  { pattern: /\b(garbej\s*kolektor|garbage\s*kolektor|garbeg\s*collector)\b/gi, replacement: 'garbage collector' },
  { pattern: /\b(res\s*kondisyen|race\s*kondisyen|reis\s*kondisi|race\s*kondition)\b/gi, replacement: 'race condition' },
  { pattern: /\b(polimorfisem|polimorpisem|polimorfism|polymorpism|poli\s*morfism|polimorphisem|polimorfizem)\b/gi, replacement: 'polymorphism' },
  { pattern: /\b(enkapsulesyen|enkapsulasion|encapsulasion)\b/gi, replacement: 'encapsulation' },
  { pattern: /\b(inheriten|inheretens|inheritens|inharitance)\b/gi, replacement: 'inheritance' },
  { pattern: /\b(abstreksyen|abstraksyen|abstraksion)\b/gi, replacement: 'abstraction' },
  { pattern: /\b(interfes|interfeis|inter\s*fes)\b/gi, replacement: 'interface' },
  { pattern: /\b(konstrakter|konstrukter|constraktor)\b/gi, replacement: 'constructor' },
  { pattern: /\b(mikroservis|mikro\s*servis|micro\s*servis|micro\s*service)\b/gi, replacement: 'microservice' },
  { pattern: /\b(asinkronus|asinkronos|asincronus|a\s*sinkronus)\b/gi, replacement: 'asynchronous' },
  { pattern: /\b(sinkronus|sinkronos|sincronus)\b/gi, replacement: 'synchronous' },
  { pattern: /\b(rifaktoring|refacturing)\b/gi, replacement: 'refactoring' },
  { pattern: /\b(midelwer|midel\s*wer|midleware|midelware)\b/gi, replacement: 'middleware' },
  { pattern: /\b(multitreding|multi\s*treding|multi\s*threading)\b/gi, replacement: 'multithreading' },
  { pattern: /\b(dedlok|ded\s*lok|dead\s*lok|dead\s*lock)\b/gi, replacement: 'deadlock' },
  { pattern: /\b(kompailer|kompiler|kompayler)\b/gi, replacement: 'compiler' },
  { pattern: /\b(kompail|kompayl)\b/gi, replacement: 'compile' },
  { pattern: /\b(dibag|dibaging|debag|debagging|dibugging)\b/gi, replacement: 'debugging' },
  { pattern: /\b(fariabel|fariable)\b/gi, replacement: 'variabel' },
  { pattern: /\b(fangsen|fangsyen|fangshen|fanksyen)\b/gi, replacement: 'function' },
  { pattern: /\b(luping|lup)\b/gi, replacement: 'looping' },
  { pattern: /\b(poin\s*ter|poynter)\b/gi, replacement: 'pointer' },

  // Databases, Web, Networking & Cloud Systems (compound DB/API terms before SQL/API)
  { pattern: /\b(res\s*ei\s*pi\s*ai|rest\s*ei\s*pi\s*ai|rest\s*eipyai)\b/gi, replacement: 'REST API' },
  { pattern: /\b(no\s*es\s*ki\s*el|no\s*eskyuel|no\s*sql|no\s*sikwel)\b/gi, replacement: 'NoSQL' },
  { pattern: /\b(posgres|posgresql|postgre\s*sql|posgres\s*ki\s*el)\b/gi, replacement: 'PostgreSQL' },
  { pattern: /\b(mai\s*es\s*ki\s*el|mai\s*sql|my\s*sql|maisikwel)\b/gi, replacement: 'MySQL' },
  { pattern: /\b(graf\s*kiu\s*el|grap\s*kiu\s*el|graph\s*ql|graf\s*ql)\b/gi, replacement: 'GraphQL' },
  { pattern: /\b(praimeri\s*ki|primary\s*ki|primeri\s*ki|praimari\s*key)\b/gi, replacement: 'primary key' },
  { pattern: /\b(foren\s*ki|forin\s*ki|foreign\s*ki|forein\s*key)\b/gi, replacement: 'foreign key' },
  { pattern: /\b(denormalisesyen|denormalisasion|denormalizasion)\b/gi, replacement: 'denormalization' },
  { pattern: /\b(normalisesyen|normalisasion|normalaiseyen|normalizasion|normalizetion)\b/gi, replacement: 'normalization' },
  { pattern: /\b(data\s*bes|data\s*base|databes|databeis|data\s*beis)\b/gi, replacement: 'database' },
  { pattern: /\b(es\s*ki\s*el|eskyuel|es\s*kyu\s*el|es\s*kiu\s*el|sikwel|sekwel)\b/gi, replacement: 'SQL' },
  { pattern: /\b(kweri|kwery|querry)\b/gi, replacement: 'query' },
  { pattern: /\b(beken|bek\s*end|back\s*end|bekend)\b/gi, replacement: 'backend' },
  { pattern: /\b(fronen|fron\s*end|front\s*end|fronend)\b/gi, replacement: 'frontend' },
  { pattern: /\b(fulstek|ful\s*stek|full\s*stek|full\s*stack)\b/gi, replacement: 'fullstack' },
  { pattern: /\b(fremwok|frem\s*work|fremwek|fremwurk|frame\s*work)\b/gi, replacement: 'framework' },
  { pattern: /\b(laibreri|laibrari|laibrery)\b/gi, replacement: 'library' },
  { pattern: /\b(web\s*soket|websoket|wep\s*soket|web\s*socket)\b/gi, replacement: 'WebSocket' },
  { pattern: /\b(jeison|jeson|jeyson)\b/gi, replacement: 'JSON' },
  { pattern: /\b(kubernetis|kuber\s*netis|kubernets)\b/gi, replacement: 'Kubernetes' },
  { pattern: /\b(doker|dokker)\b/gi, replacement: 'Docker' },
  { pattern: /\b(konteiner|kontener)\b/gi, replacement: 'container' },
  { pattern: /\b(leitensi|letensi|latensy)\b/gi, replacement: 'latency' },
  { pattern: /\b(truput|truhput|troughput|thruput|trough\s*put)\b/gi, replacement: 'throughput' },
  { pattern: /\b(benwit|bendwit|bandwit|ben\s*wit|band\s*width)\b/gi, replacement: 'bandwidth' },
  { pattern: /\b(enkripsyen|enkripsion|encripsion)\b/gi, replacement: 'encryption' },
  { pattern: /\b(autentikesyen|othentikesyen|autentikasion)\b/gi, replacement: 'authentication' },
  { pattern: /\b(otorisesyen|autorisesyen|otorisasion)\b/gi, replacement: 'authorization' },
  { pattern: /\b(virtualisesyen|virtualisasion)\b/gi, replacement: 'virtualization' },
  { pattern: /\b(taip\s*skrip|taipskrip|type\s*skrip|type\s*script)\b/gi, replacement: 'TypeScript' },
  { pattern: /\b(jafa\s*skrip|java\s*skrip|java\s*script|jafaskrip)\b/gi, replacement: 'JavaScript' },
  { pattern: /\b(paiton|payton|pyton)\b/gi, replacement: 'Python' },
  { pattern: /\b(supabes|supa\s*bes|supa\s*base)\b/gi, replacement: 'Supabase' },
  { pattern: /\b(git\s*hap|githap|git\s*hub)\b/gi, replacement: 'GitHub' },
  { pattern: /\b(neks\s*je\s*es|next\s*je\s*es|next\s*js)\b/gi, replacement: 'Next.js' },
  { pattern: /\b(ti\s*si\s*pi\s*ai\s*pi|ticipi\s*aipi)\b/gi, replacement: 'TCP/IP' },
  { pattern: /\b(eic\s*ti\s*ti\s*pi|ha\s*te\s*te\s*pe)\b/gi, replacement: 'HTTP' },
  { pattern: /\b(ei\s*pi\s*ai|eipyai|e\s*pi\s*ai|eipiay)\b/gi, replacement: 'API' },
  { pattern: /\b(je\s*we\s*te|j\s*w\s*t)\b/gi, replacement: 'JWT' },
  { pattern: /\b(yu\s*ai|ui)\b/gi, replacement: 'UI' },
  { pattern: /\b(yu\s*eks|yu\s*ex)\b/gi, replacement: 'UX' },
  { pattern: /\b(ti\s*ti\s*es|tities|te\s*te\s*es)\b/gi, replacement: 'TTS' },
  { pattern: /\b(es\s*ti\s*ti|es\s*te\s*te)\b/gi, replacement: 'STT' },
  { pattern: /\b(si\s*pi\s*yu|se\s*pe\s*u)\b/gi, replacement: 'CPU' },
  { pattern: /\b(ji\s*pi\s*yu|ge\s*pe\s*u)\b/gi, replacement: 'GPU' },
];

const STOP_WORDS = new Set([
  // Indonesian common words
  'yang', 'dengan', 'untuk', 'adalah', 'dalam', 'pada', 'atau', 'juga', 'karena',
  'sebagai', 'akan', 'bisa', 'dapat', 'jadi', 'kita', 'saya', 'kalian', 'mereka',
  'kalau', 'misalnya', 'seperti', 'tetapi', 'namun', 'ketika', 'saat', 'oleh',
  'bahwa', 'antara', 'setiap', 'semua', 'beberapa', 'lebih', 'sangat', 'hanya',
  'harus', 'telah', 'sudah', 'belum', 'tidak', 'bukan', 'melalui', 'tersebut',
  'tentang', 'secara', 'suatu', 'agar', 'yaitu', 'yakni', 'serta', 'maupun',
  'hingga', 'sampai', 'dari', 'lain', 'lainnya', 'bila', 'jika', 'maka', 'masih',
  'sedang', 'perlu', 'banyak', 'sedikit', 'memiliki', 'menggunakan', 'digunakan',
  'menjadi', 'dilakukan', 'membuat', 'dimana', 'kapan', 'bagaimana', 'kenapa',
  'mengapa', 'siapa', 'berapa', 'pertama', 'kedua', 'ketiga', 'selanjutnya',
  'terakhir', 'sebelum', 'sesudah', 'sebelumnya', 'berbeda', 'sama', 'besar',
  'kecil', 'tinggi', 'rendah', 'baru',
  // English common words
  'this', 'that', 'these', 'those', 'with', 'from', 'into', 'onto', 'over', 'under',
  'about', 'above', 'after', 'again', 'against', 'almost', 'also', 'although', 'always',
  'among', 'another', 'because', 'before', 'being', 'below', 'between', 'both', 'could',
  'does', 'doing', 'done', 'down', 'during', 'each', 'either', 'enough', 'every', 'first',
  'further', 'have', 'having', 'here', 'however', 'itself', 'just', 'large', 'last',
  'least', 'less', 'like', 'long', 'make', 'makes', 'making', 'many', 'might', 'more',
  'most', 'much', 'must', 'need', 'never', 'next', 'only', 'other', 'others', 'part',
  'same', 'second', 'should', 'show', 'shown', 'since', 'small', 'some', 'still', 'such',
  'take', 'takes', 'than', 'their', 'them', 'then', 'there', 'they', 'thing', 'things',
  'think', 'through', 'time', 'until', 'upon', 'used', 'using', 'very', 'want', 'well',
  'were', 'what', 'when', 'where', 'which', 'while', 'will', 'within', 'without', 'work',
  'works', 'would', 'your', 'yours',
]);

const KEYWORD_EXTRACTION_NOISE = new Set([
  'slide', 'slides', 'chapter', 'section', 'page', 'overview', 'summary',
  'conclusion', 'introduction', 'example', 'examples', 'note', 'notes',
  'lecture', 'topic', 'berikut', 'contoh', 'bagian', 'materi', 'kuliah', 'halaman',
]);

const DOMAIN_SIGNAL_TERMS = new Set([
  'algorithm', 'algoritma', 'dijkstra', 'flowchart', 'polymorphism', 'normalization',
  'denormalization', 'backpropagation', 'database', 'postgresql', 'mysql', 'nosql',
  'graphql', 'websocket', 'kubernetes', 'docker', 'typescript', 'javascript', 'python',
  'compiler', 'interpreter', 'recursion', 'rekursif', 'memoization', 'backtracking',
  'traversal', 'heuristic', 'heuristik', 'gradient', 'descent', 'neural', 'network',
  'transformer', 'embedding', 'tokenization', 'regression', 'classification', 'clustering',
  'overfitting', 'underfitting', 'hyperparameter', 'convolution', 'tensor', 'matrix',
  'vector', 'eigenvalue', 'fourier', 'laplace', 'markov', 'bayesian', 'gaussian',
  'entropy', 'binary', 'heap', 'min-heap', 'max-heap', 'queue', 'stack', 'array',
  'linked', 'hash', 'node', 'graph', 'graf', 'tree', 'trie', 'avl', 'red-black',
  'encapsulation', 'inheritance', 'abstraction', 'interface', 'constructor', 'middleware',
  'microservice', 'asynchronous', 'synchronous', 'concurrency', 'multithreading', 'deadlock',
  'semaphore', 'mutex', 'latency', 'throughput', 'bandwidth', 'protocol', 'encryption',
  'authentication', 'authorization', 'virtualization', 'container', 'kernel', 'syscall',
  'pointer', 'memory', 'cache', 'index', 'indexing', 'query', 'schema', 'transaction',
  'acid', 'rest', 'json', 'http', 'https', 'grpc', 'mqtt', 'oauth', 'jwt', 'cors', 'csrf',
  'real-time', 'big-o', 'kruskal', 'bellman-ford', 'floyd-warshall', 'supabase', 'mermaid',
  'genome', 'protein', 'enzyme', 'catalyst', 'synapse', 'mitosis', 'thermodynamics',
  'quantum', 'relativity', 'electromagnetic', 'kinetics', 'stoichiometry', 'metabolism',
]);

const DOMAIN_SUFFIX_REGEX =
  /(?:tion|sion|ism|ity|ics|ogy|ware|base|sync|graph|tree|sort|heap|hash|node|queue|stack|cache|query|index|layer|model|token|chain|mutex|thread|socket|packet|kernel|shader|parser|syntax|schema|vector|matrix|scalar|metry|lysis|thesis|genesis)$/i;

interface KeywordCandidate {
  canonical: string;
  score: number;
  isCapitalizedOrDomain: boolean;
  count: number;
}

function hasInternalUppercase(term: string): boolean {
  return /[a-z][A-Z]/.test(term) || /^[A-Z]{2,}[a-z]/.test(term);
}

function isAllCapsAcronym(term: string): boolean {
  return /^[A-Z][A-Z0-9-]{2,7}$/.test(term) && /[A-Z]{2,}/.test(term);
}

function isDistinctiveCasing(term: string): boolean {
  return isAllCapsAcronym(term) || hasInternalUppercase(term) || /^[A-Z]/.test(term);
}

function pickBetterCasing(existing: string, incoming: string): string {
  const rank = (s: string): number => {
    if (hasInternalUppercase(s)) return 4;
    if (isAllCapsAcronym(s)) return 3;
    if (/^[A-Z][a-z]/.test(s)) return 2;
    return 1;
  };
  return rank(incoming) > rank(existing) ? incoming : existing;
}

/**
 * Extracts up to 20 high-signal technical terms from lecture slides
 * (length >= 4, deduplicated, capitalized & domain terms ranked first)
 * for Deepgram dynamic keyword boosting and fuzzy transcript snapping.
 */
export function extractSlideKeywords(
  slides: Array<{ raw_text?: string; smart_title?: string }>
): string[] {
  if (!Array.isArray(slides) || slides.length === 0) return [];

  const candidates = new Map<string, KeywordCandidate>();

  const ingestText = (text: string | undefined, isTitle: boolean) => {
    if (!text || !text.trim()) return;

    // Remove URLs and code/markdown punctuation noise before tokenizing
    const cleaned = text
      .replace(/https?:\/\/\S+/gi, ' ')
      .replace(/www\.\S+/gi, ' ')
      .replace(/[`*_~#>|[\]()]/g, ' ');

    const tokenRegex = /[A-Za-z][A-Za-z0-9+#-]*[A-Za-z0-9+#]/g;
    let match: RegExpExecArray | null;

    while ((match = tokenRegex.exec(cleaned)) !== null) {
      const rawToken = match[0].replace(/^[-+#]+|[-]+$/g, '');
      if (rawToken.length < 4) continue;
      if (!/[A-Za-z]{2,}/.test(rawToken)) continue;
      if (/^\d+$/.test(rawToken)) continue;

      const lower = rawToken.toLowerCase();
      if (STOP_WORDS.has(lower) || KEYWORD_EXTRACTION_NOISE.has(lower)) continue;

      // Determine whether token is capitalized mid-sentence (strong proper-noun/domain signal)
      const prefix = cleaned.slice(Math.max(0, match.index - 3), match.index);
      const isAtSentenceStart = match.index === 0 || /[.!?:\n]\s*$/.test(prefix);

      const isAcronym = isAllCapsAcronym(rawToken);
      const isCamel = hasInternalUppercase(rawToken);
      const isTitleCase = /^[A-Z][a-z]/.test(rawToken);
      const isDomain = DOMAIN_SIGNAL_TERMS.has(lower) || DOMAIN_SUFFIX_REGEX.test(lower);
      const isHyphenated = rawToken.includes('-');

      let delta = isTitle ? 3.5 : 1.0;
      if (isCamel) delta += 4.5;
      else if (isAcronym) delta += 4.0;
      else if (isTitleCase && !isAtSentenceStart) delta += 3.0;
      else if (isTitleCase) delta += 0.8;

      if (isDomain) delta += 3.5;
      if (isHyphenated) delta += 2.2;
      if (rawToken.length >= 8) delta += 1.0;

      const capitalizedOrDomain = isCamel || isAcronym || isDomain || (isTitleCase && !isAtSentenceStart);

      const existing = candidates.get(lower);
      if (existing) {
        existing.count += 1;
        // Diminishing frequency bonus so one repeated filler word cannot crowd out unique domain terms
        const freqBoost = existing.count <= 4 ? 1.1 : 0.2;
        existing.score += isTitle ? 2.5 : freqBoost;
        if (capitalizedOrDomain) existing.isCapitalizedOrDomain = true;
        existing.canonical = pickBetterCasing(existing.canonical, rawToken);
      } else {
        candidates.set(lower, {
          canonical: rawToken,
          score: delta,
          isCapitalizedOrDomain: capitalizedOrDomain,
          count: 1,
        });
      }
    }
  };

  for (const slide of slides) {
    if (!slide) continue;
    ingestText(slide.smart_title, true);
    ingestText(slide.raw_text, false);
  }

  return Array.from(candidates.values())
    .sort((a, b) => {
      if (a.isCapitalizedOrDomain !== b.isCapitalizedOrDomain) {
        return a.isCapitalizedOrDomain ? -1 : 1;
      }
      if (b.score !== a.score) return b.score - a.score;
      if (b.canonical.length !== a.canonical.length) {
        return b.canonical.length - a.canonical.length;
      }
      return a.canonical.localeCompare(b.canonical);
    })
    .slice(0, 20)
    .map((c) => c.canonical);
}

function levenshteinDistance(a: string, b: string, maxDist = 2): number {
  const m = a.length;
  const n = b.length;
  if (Math.abs(m - n) > maxDist) return maxDist + 1;
  if (a === b) return 0;

  let prev = new Array<number>(n + 1);
  let curr = new Array<number>(n + 1);

  for (let j = 0; j <= n; j++) prev[j] = j;

  for (let i = 1; i <= m; i++) {
    curr[0] = i;
    let rowMin = curr[0];
    const ca = a.charCodeAt(i - 1);

    for (let j = 1; j <= n; j++) {
      const cost = ca === b.charCodeAt(j - 1) ? 0 : 1;
      const val = Math.min(
        prev[j] + 1,
        curr[j - 1] + 1,
        prev[j - 1] + cost
      );
      curr[j] = val;
      if (val < rowMin) rowMin = val;
    }

    if (rowMin > maxDist) return maxDist + 1;
    const tmp = prev;
    prev = curr;
    curr = tmp;
  }

  return prev[n];
}

function isSimpleInflection(a: string, b: string): boolean {
  const [shorter, longer] = a.length <= b.length ? [a, b] : [b, a];
  if (!longer.startsWith(shorter)) return false;
  const suffix = longer.slice(shorter.length);
  return suffix === 's' || suffix === 'es' || suffix === 'd' || suffix === 'ed';
}

/**
 * Snaps misheard words (length >= 5) to exact technical terms from uploaded
 * lecture slides using Levenshtein distance <= 2 and similarity >= 0.78.
 */
export function fuzzySnapToSlideVocabulary(
  text: string,
  slideVocabulary: string[]
): AutoCorrectionResult {
  if (!text || !text.trim() || !Array.isArray(slideVocabulary) || slideVocabulary.length === 0) {
    return { correctedText: text || '', fixes: [] };
  }

  const singleWordVocab: Array<{ term: string; lower: string }> = [];
  const multiWordVocab: Array<{ term: string; lower: string; wordCount: number }> = [];
  const exactSingleMap = new Map<string, string>();
  const seenVocab = new Set<string>();

  for (const rawTerm of slideVocabulary) {
    if (typeof rawTerm !== 'string') continue;
    const term = rawTerm.trim();
    if (term.length < 4) continue;
    const lower = term.toLowerCase();
    if (seenVocab.has(lower) || STOP_WORDS.has(lower)) continue;
    seenVocab.add(lower);

    const words = term.split(/\s+/);
    if (words.length === 1) {
      singleWordVocab.push({ term, lower });
      exactSingleMap.set(lower, term);
    } else if (words.length <= 3 && term.length >= 5) {
      multiWordVocab.push({ term, lower, wordCount: words.length });
    }
  }

  if (singleWordVocab.length === 0 && multiWordVocab.length === 0) {
    return { correctedText: text, fixes: [] };
  }

  const seenFixes = new Map<string, TranscriptFix>();
  let working = text;

  // 1. Multi-word phrase fuzzy snapping using a sliding word window (handles odd/even boundaries)
  if (multiWordVocab.length > 0) {
    const sortedMulti = [...multiWordVocab].sort((a, b) => b.wordCount - a.wordCount);
    const parts = working.split(/(\s+)/);
    // Word tokens live at even indices when text starts with a word, or wherever !/^\s+$/.test(part)
    const wordIndices: number[] = [];
    for (let i = 0; i < parts.length; i++) {
      if (parts[i] && !/^\s+$/.test(parts[i])) {
        wordIndices.push(i);
      }
    }

    for (let wi = 0; wi < wordIndices.length; wi++) {
      let matchedAdvance = 0;

      for (const entry of sortedMulti) {
        if (wi + entry.wordCount > wordIndices.length) continue;

        const firstPartIdx = wordIndices[wi];
        const lastPartIdx = wordIndices[wi + entry.wordCount - 1];
        const rawSpan = parts.slice(firstPartIdx, lastPartIdx + 1).join('');

        const leadMatch = rawSpan.match(/^([^A-Za-z0-9]*)/);
        const trailMatch = rawSpan.match(/([^A-Za-z0-9]*)$/);
        const leadPunct = leadMatch ? leadMatch[1] : '';
        const trailPunct = trailMatch ? trailMatch[1] : '';
        const coreSpan = rawSpan.slice(leadPunct.length, rawSpan.length - trailPunct.length);
        const normalizedCore = coreSpan.replace(/\s+/g, ' ').trim();
        const coreLower = normalizedCore.toLowerCase();

        if (coreLower.length < 5) continue;

        if (coreLower === entry.lower) {
          if (isDistinctiveCasing(entry.term)) {
            parts[firstPartIdx] = `${leadPunct}${entry.term}${trailPunct}`;
            for (let k = firstPartIdx + 1; k <= lastPartIdx; k++) parts[k] = '';
          }
          matchedAdvance = entry.wordCount;
          break;
        }

        if (isSimpleInflection(coreLower, entry.lower)) continue;
        const dist = levenshteinDistance(coreLower, entry.lower, 2);
        if (dist > 2) continue;
        const similarity = 1 - dist / Math.max(coreLower.length, entry.lower.length);
        if (similarity < 0.78) continue;

        const fixKey = `${coreLower}->${entry.lower}`;
        if (!seenFixes.has(fixKey)) {
          seenFixes.set(fixKey, { from: normalizedCore, to: entry.term });
        }

        parts[firstPartIdx] = `${leadPunct}${entry.term}${trailPunct}`;
        for (let k = firstPartIdx + 1; k <= lastPartIdx; k++) parts[k] = '';
        matchedAdvance = entry.wordCount;
        break;
      }

      if (matchedAdvance > 1) {
        wi += matchedAdvance - 1;
      }
    }

    working = parts.join('');
  }

  // 2. Single-word fuzzy snapping (words length >= 5, Levenshtein <= 2, similarity >= 0.78)
  if (singleWordVocab.length > 0) {
    working = working.replace(/[A-Za-z][A-Za-z0-9'-]*[A-Za-z0-9]/g, (token) => {
      const lower = token.toLowerCase();

      // Exact vocabulary match: never fuzzy-snap to a different word; apply distinctive casing if needed
      const exactMatch = exactSingleMap.get(lower);
      if (exactMatch) {
        return isDistinctiveCasing(exactMatch) ? exactMatch : token;
      }

      if (token.length < 5 || STOP_WORDS.has(lower)) {
        return token;
      }

      let bestCandidate: { term: string; lower: string; dist: number; similarity: number } | null =
        null;

      for (const candidate of singleWordVocab) {
        if (Math.abs(lower.length - candidate.lower.length) > 2) continue;
        if (isSimpleInflection(lower, candidate.lower)) continue;

        const dist = levenshteinDistance(lower, candidate.lower, 2);
        if (dist === 0 || dist > 2) continue;

        const maxLen = Math.max(lower.length, candidate.lower.length);
        const similarity = 1 - dist / maxLen;
        if (similarity < 0.78) continue;

        const isBetter =
          !bestCandidate ||
          similarity > bestCandidate.similarity ||
          (similarity === bestCandidate.similarity && dist < bestCandidate.dist) ||
          (similarity === bestCandidate.similarity &&
            dist === bestCandidate.dist &&
            candidate.lower[0] === lower[0] &&
            bestCandidate.lower[0] !== lower[0]);

        if (isBetter) {
          bestCandidate = {
            term: candidate.term,
            lower: candidate.lower,
            dist,
            similarity,
          };
        }
      }

      if (!bestCandidate) return token;

      const replacement =
        !isDistinctiveCasing(bestCandidate.term) && /^[A-Z]/.test(token)
          ? bestCandidate.term.charAt(0).toUpperCase() + bestCandidate.term.slice(1)
          : bestCandidate.term;

      const fixKey = `${lower}->${bestCandidate.lower}`;
      if (!seenFixes.has(fixKey)) {
        seenFixes.set(fixKey, { from: token, to: replacement });
      }
      return replacement;
    });
  }

  return {
    correctedText: working,
    fixes: Array.from(seenFixes.values()),
  };
}

export function autoCorrectTranscript(
  rawText: string,
  lang: Language = 'id',
  slideVocabulary?: string[]
): AutoCorrectionResult {
  if (!rawText || !rawText.trim()) {
    return { correctedText: '', fixes: [] };
  }

  let working = rawText.replace(/\s+/g, ' ').trim();
  const seenFixes = new Map<string, TranscriptFix>();

  for (const rule of PHONETIC_RULES) {
    working = working.replace(rule.pattern, (matched) => {
      if (matched.toLowerCase() !== rule.replacement.toLowerCase()) {
        const key = `${matched.toLowerCase()}->${rule.replacement.toLowerCase()}`;
        if (!seenFixes.has(key)) {
          seenFixes.set(key, { from: matched, to: rule.replacement });
        }
      }
      return rule.replacement;
    });
  }

  if (Array.isArray(slideVocabulary) && slideVocabulary.length > 0) {
    const snapped = fuzzySnapToSlideVocabulary(working, slideVocabulary);
    working = snapped.correctedText;
    for (const fix of snapped.fixes) {
      const key = `${fix.from.toLowerCase()}->${fix.to.toLowerCase()}`;
      if (!seenFixes.has(key)) {
        seenFixes.set(key, fix);
      }
    }
  }

  // Light Indonesian academic filler cleanup while preserving meaning
  if (lang === 'id') {
    working = working.replace(/\b(e+h+|a+h+|m+m+)\b/gi, '').replace(/\s{2,}/g, ' ').trim();
  }

  if (working.length > 0 && !/^[a-z]+[A-Z]/.test(working)) {
    working = working.charAt(0).toUpperCase() + working.slice(1);
  }

  return {
    correctedText: working,
    fixes: Array.from(seenFixes.values()),
  };
}
