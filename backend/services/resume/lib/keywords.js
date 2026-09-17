/**
 * Hard-skill keywords, found with a fixed dictionary instead of a model call.
 *
 * Powers the free keyword check on the JD Match page: instant, free, and the
 * same answer every time for the same text. Each entry is
 * [canonical name, ...aliases]. Aliases match whole words, so "Java" never
 * matches inside "JavaScript" and "SQL" never inside "MySQL". An alias that
 * starts with "=" is case-sensitive, for words that are also ordinary English
 * ("Excel" the product, not "excel at"). One that starts with "~" is an
 * everyday word ("node", "react"). Soft skills are left out on purpose: they
 * are too vague to match reliably and say little about fit.
 *
 * Known limits. They only affect this free check, never the paid match:
 * - a case-sensitive alias still matches a capitalised word at the start of a
 *   sentence or inside a name ("Excel in a fast-paced role", "American Express");
 * - "node", "react", "angular" and "bootstrap" also match their everyday meanings;
 * - C, Go, R and Spring are only found in longer phrases ("C programming", "Spring Boot");
 * - a word hyphenated across a line break is not joined back together.
 * A skill found only through "=" or "~" aliases never implies another skill.
 */

const SKILLS = [
  // Languages
  ["JavaScript", "javascript", "js", "es6", "ecmascript"],
  ["TypeScript", "typescript"],
  ["Python", "python"],
  ["Java", "java", "core java"],
  ["C++", "c++", "cpp", "c/c++"],
  ["C", "c programming", "c language", "embedded c", "c/c++"],
  ["C#", "c#", "csharp", "c sharp"],
  ["Go", "golang", "go lang", "go programming"],
  ["Rust", "=Rust"],
  ["Kotlin", "kotlin"],
  ["Swift", "=Swift", "swiftui"],
  ["Dart", "=Dart"],
  ["PHP", "php"],
  ["Ruby", "=Ruby", "ruby on rails"],
  ["Scala", "=Scala"],
  ["R", "r programming", "r language", "rstudio"],
  ["Elixir", "elixir"],
  ["SQL", "sql", "pl/sql", "t-sql"],
  ["Bash", "bash", "shell scripting", "shell script"],
  // Frontend
  ["HTML", "html", "html5"],
  ["CSS", "css", "css3"],
  ["React", "~react", "react.js", "reactjs", "react js"],
  ["Next.js", "next.js", "nextjs", "next js"],
  ["Angular", "~angular", "angularjs"],
  ["Vue.js", "vue", "vue.js", "vuejs", "vue js"],
  ["Svelte", "svelte", "sveltekit"],
  ["Redux", "redux", "redux toolkit"],
  ["Tailwind CSS", "tailwind", "tailwindcss", "tailwind css"],
  ["Bootstrap", "~bootstrap"],
  ["Sass", "sass", "scss"],
  ["jQuery", "jquery"],
  ["Webpack", "webpack"],
  ["Vite", "vite"],
  // Backend
  ["Node.js", "node.js", "nodejs", "node js", "~node"],
  ["Express.js", "=Express", "express.js", "expressjs", "express js"],
  ["NestJS", "nestjs", "nest.js", "nest js"],
  ["Django", "django"],
  ["Flask", "=Flask"],
  ["FastAPI", "fastapi"],
  ["Spring Boot", "spring boot", "springboot"],
  ["Spring", "spring framework", "spring mvc"],
  ["Hibernate", "hibernate"],
  [".NET", ".net", "dotnet", "asp.net", ".net core", "vb.net"],
  ["Laravel", "laravel"],
  ["Ruby on Rails", "ruby on rails"],
  ["Phoenix", "=Phoenix", "phoenix framework", "liveview"],
  ["REST APIs", "rest api", "rest apis", "restful", "restful api", "restful apis", "rest-api", "rest services"],
  ["GraphQL", "graphql"],
  ["gRPC", "grpc"],
  ["WebSockets", "websocket", "websockets", "web sockets", "socket.io"],
  ["Microservices", "microservices", "microservice", "micro-services"],
  ["Authentication", "authentication"],
  ["Authorization", "rbac", "role based access control"],
  ["OAuth", "oauth", "oauth2", "oauth 2.0"],
  ["JWT", "jwt", "json web token", "json web tokens"],
  ["API Security", "api security"],
  ["Message Queues", "message queue", "message queues", "message broker", "message brokers"],
  ["Kafka", "kafka", "apache kafka"],
  ["RabbitMQ", "rabbitmq"],
  ["Caching", "caching"],
  ["System Design", "system design", "systems design", "low level design", "high level design"],
  ["Distributed Systems", "distributed systems", "distributed system"],
  ["Event-Driven Architecture", "event-driven", "event driven"],
  ["Design Patterns", "design patterns"],
  ["Serverless", "serverless"],
  // Data stores
  ["MongoDB", "mongodb", "mongo db", "mongo"],
  ["Mongoose", "mongoose"],
  ["MySQL", "mysql"],
  ["PostgreSQL", "postgresql", "postgres"],
  ["SQLite", "sqlite"],
  ["NoSQL", "nosql", "no-sql"],
  ["Redis", "redis"],
  ["Elasticsearch", "elasticsearch", "elastic search"],
  ["DynamoDB", "dynamodb"],
  ["Firebase", "firebase", "firestore"],
  ["Supabase", "supabase"],
  ["Prisma", "prisma"],
  ["Sequelize", "sequelize"],
  ["Ecto", "ecto"],
  // Cloud and DevOps
  ["AWS", "aws", "amazon web services", "ec2", "amazon s3"],
  ["Azure", "azure", "microsoft azure"],
  ["Google Cloud", "gcp", "google cloud", "google cloud platform"],
  ["Docker", "docker", "dockerfile", "docker compose"],
  ["Kubernetes", "kubernetes", "k8s"],
  ["Terraform", "terraform"],
  ["Ansible", "ansible"],
  ["Jenkins", "jenkins"],
  ["GitHub Actions", "github actions"],
  ["CI/CD", "ci/cd", "ci cd", "continuous integration", "continuous delivery", "continuous deployment"],
  ["Nginx", "nginx"],
  ["Linux", "linux", "ubuntu", "unix"],
  ["Load Balancing", "load balancing", "load balancer", "load balancers"],
  ["Prometheus", "prometheus"],
  ["Grafana", "grafana"],
  ["OpenTelemetry", "opentelemetry"],
  // Tools and practices
  ["Git", "git"],
  ["GitHub", "github"],
  ["GitLab", "gitlab"],
  ["Bitbucket", "bitbucket"],
  ["Jira", "jira"],
  ["Postman", "=Postman"],
  ["Figma", "figma"],
  ["Agile", "=Agile", "agile methodology", "agile methodologies"],
  ["Scrum", "scrum"],
  ["Unit Testing", "unit testing", "unit tests", "unit test", "tdd", "test-driven development", "test driven development"],
  ["Test Automation", "test automation", "automated testing", "automation testing", "testing frameworks"],
  ["Jest", "=Jest"],
  ["Mocha", "=Mocha"],
  ["Cypress", "cypress"],
  ["Playwright", "playwright"],
  ["Selenium", "selenium"],
  ["JUnit", "junit"],
  ["PyTest", "pytest"],
  // Computer science fundamentals
  ["Data Structures", "data structures", "data structure", "dsa"],
  ["Algorithms", "algorithms", "algorithm", "dsa"],
  ["OOP", "oop", "oops", "object oriented programming", "object-oriented programming", "object oriented design"],
  ["DBMS", "dbms", "database management systems", "database management system"],
  ["Operating Systems", "operating systems", "operating system"],
  ["Computer Networks", "computer networks", "computer networking"],
  // Data and AI
  ["Machine Learning", "machine learning", "ml"],
  ["Deep Learning", "deep learning"],
  ["NLP", "nlp", "natural language processing"],
  ["Computer Vision", "computer vision", "opencv"],
  ["Generative AI", "generative ai", "genai", "gen ai", "llm", "llms", "large language models"],
  ["LangChain", "langchain"],
  ["TensorFlow", "tensorflow"],
  ["PyTorch", "pytorch"],
  ["Keras", "keras"],
  ["scikit-learn", "scikit-learn", "sklearn", "scikit learn"],
  ["Pandas", "pandas"],
  ["NumPy", "numpy"],
  ["Jupyter", "jupyter"],
  ["Data Analysis", "data analysis", "data analytics"],
  ["Data Visualization", "data visualization", "data visualisation"],
  ["Statistics", "statistics", "statistical analysis"],
  ["Power BI", "power bi", "powerbi"],
  ["Tableau", "tableau"],
  ["Excel", "=Excel", "ms excel", "microsoft excel", "advanced excel"],
  ["Apache Spark", "=Spark", "pyspark", "apache spark"],
  ["Spark SQL", "spark sql"],
  ["Airflow", "=Airflow", "apache airflow"],
  ["ETL", "etl", "elt"],
  // Mobile
  ["React Native", "react native"],
  ["Flutter", "flutter"],
  ["Android", "android"],
  ["iOS", "ios"],
  // Security
  ["OWASP", "owasp"],
  ["Cybersecurity", "cybersecurity", "cyber security", "information security"],
];

/** Every canonical skill name, in dictionary order. */
export const SKILL_NAMES = Object.freeze(SKILLS.map(([skill]) => skill));

/**
 * Skills a resume shows by implication: React work is JavaScript work. Only
 * the resume side uses them, so a React resume meets a job that asks for
 * JavaScript, but a JavaScript resume does not meet a job that asks for React.
 * Frozen, lists included, so no importer can change matching for everyone.
 */
export const IMPLIES = Object.freeze(
  Object.fromEntries(
    Object.entries({
      TypeScript: ["JavaScript"],
      React: ["JavaScript"],
      "Next.js": ["React"],
      "Vue.js": ["JavaScript"],
      Angular: ["JavaScript"],
      Svelte: ["JavaScript"],
      Redux: ["JavaScript"],
      jQuery: ["JavaScript"],
      "Node.js": ["JavaScript"],
      "Express.js": ["Node.js"],
      NestJS: ["Node.js", "TypeScript"],
      "React Native": ["React"],
      "Tailwind CSS": ["CSS"],
      Bootstrap: ["CSS"],
      Sass: ["CSS"],
      "Spring Boot": ["Spring"],
      Spring: ["Java"],
      Hibernate: ["Java"],
      JUnit: ["Java"],
      Django: ["Python"],
      Flask: ["Python"],
      FastAPI: ["Python"],
      Pandas: ["Python"],
      NumPy: ["Python"],
      PyTest: ["Python"],
      "scikit-learn": ["Python", "Machine Learning"],
      "Deep Learning": ["Machine Learning"],
      TensorFlow: ["Python", "Deep Learning"],
      PyTorch: ["Python", "Deep Learning"],
      Keras: ["Python", "Deep Learning"],
      "Spark SQL": ["Apache Spark", "SQL"],
      Laravel: ["PHP"],
      "Ruby on Rails": ["Ruby"],
      Phoenix: ["Elixir"],
      Ecto: ["Elixir"],
      Mongoose: ["MongoDB"],
      MySQL: ["SQL"],
      PostgreSQL: ["SQL"],
      SQLite: ["SQL"],
      GitHub: ["Git"],
      GitLab: ["Git"],
      Bitbucket: ["Git"],
      "GitHub Actions": ["GitHub", "CI/CD"],
      Jenkins: ["CI/CD"],
      Flutter: ["Dart"],
    }).map(([skill, implied]) => [skill, Object.freeze(implied)])
  )
);

/** Fewer recognised skills than this in a job description is too little to judge fit. */
export const MIN_JD_SKILLS = 3;

/** Below this share of the job's skills the overlap is "low" rather than "good". */
const GOOD_COVERAGE = 0.34;

const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Where an alias may start and end. Before it: not a letter, digit, "#" or
 * ".", so "node.js" never yields "js". After it: not a letter or "#"; a single
 * "+" is fine ("React+Redux") but "++" is not, so "embedded c" never matches
 * inside "embedded c++"; digits are fine unless a word carries on after them,
 * so "Python3" and "C++17" count.
 */
const BEFORE = "(?<![a-zA-Z0-9#.])";
const AFTER = "(?![a-zA-Z#]|\\+\\+|[0-9]+[a-zA-Z])";

/**
 * One regex per distinct spelling. A space in an alias also matches a hyphen,
 * so "machine learning" finds "machine-learning"; a hyphen matches only a
 * hyphen, so "no-sql" never finds the phrase "no SQL". "=" and "~" aliases are
 * weak: they still count as the skill, but see `scan`.
 */
const matchersFor = (aliases) => {
  const matchers = new Map();

  for (const alias of aliases) {
    const caseSensitive = alias.startsWith("=");
    const weak = caseSensitive || alias.startsWith("~");
    const word = weak ? alias.slice(1) : alias;
    const source = `${BEFORE}${escapeRegExp(word).replace(/ /g, "[ -]")}${AFTER}`;

    matchers.set(`${caseSensitive}:${weak}:${source}`, { caseSensitive, weak, pattern: new RegExp(source, "g") });
  }

  return [...matchers.values()];
};

const MATCHERS = SKILLS.map(([skill, ...aliases]) => ({ skill, matchers: matchersFor(aliases) }));

/** Collapse whitespace, unify dashes and drop soft hyphens, so PDF line breaks and typography do not hide a phrase. */
const normalise = (value) =>
  typeof value === "string"
    ? value.replace(/\xAD/g, "").replace(/[\u2010-\u2015]/g, "-").replace(/\s+/g, " ").trim()
    : "";

/** Lower case that keeps every character's length, so positions found in either text line up. */
const lowerSameLength = (text) =>
  Array.from(text, (character) => {
    const lower = character.toLowerCase();
    return lower.length === character.length ? lower : character;
  }).join("");

/**
 * The skills in the text, as a map from dictionary position to whether any of
 * the skill's matches came through a strong alias. A match inside a longer
 * match belongs to the longer one: "NoSQL" is not SQL, "Tailwind CSS" is not
 * CSS on its own, and "React JS" is React, not JavaScript.
 */
const scan = (value) => {
  const original = normalise(value);
  const found = [];

  if (!original) return new Map();

  const lower = lowerSameLength(original);

  MATCHERS.forEach(({ matchers }, order) => {
    for (const { caseSensitive, weak, pattern } of matchers) {
      for (const match of (caseSensitive ? original : lower).matchAll(pattern)) {
        found.push({ order, weak, start: match.index, end: match.index + match[0].length });
      }
    }
  });

  // By start, and longest first among matches that start together, so any match
  // that contains another has been seen before it. One pass then finds every
  // match inside a longer one; identical spans (an alias shared by two skills) all stay.
  found.sort((a, b) => a.start - b.start || b.end - a.end);

  const skills = new Map();
  let furthestEnd = -1;
  let furthestEndStart = -1;

  for (const match of found) {
    const inside = furthestEnd > match.end || (furthestEnd === match.end && furthestEndStart < match.start);

    if (!inside) skills.set(match.order, skills.get(match.order) === true || !match.weak);

    if (match.end > furthestEnd) {
      furthestEnd = match.end;
      furthestEndStart = match.start;
    }
  }

  return skills;
};

const namesOf = (orders) => [...orders].sort((a, b) => a - b).map((order) => MATCHERS[order].skill);

/** Canonical skill names found in the text, in dictionary order, each once. */
export const findSkills = (value) => namesOf(scan(value).keys());

/** The skills plus everything they imply, following chains such as Next.js, then React, then JavaScript. */
const withImplied = (skills) => {
  const all = new Set(skills);
  const queue = [...skills];

  while (queue.length) {
    for (const implied of IMPLIES[queue.pop()] ?? []) {
      if (!all.has(implied)) {
        all.add(implied);
        queue.push(implied);
      }
    }
  }

  return all;
};

const fitOf = (jdSkillCount, matchedCount, coverage) => {
  if (jdSkillCount < MIN_JD_SKILLS) return "unknown";
  if (matchedCount === 0) return "unrelated";
  return coverage < GOOD_COVERAGE ? "low" : "good";
};

/**
 * How many of the job's skills the resume shows, directly or by implication.
 * Only skills the resume shows through a strong alias imply others, so a
 * linked-list "node" or "American Express" can't add JavaScript.
 *
 * `fit` is "unknown" when the job names too few dictionary skills (a design or
 * sales role, say), "unrelated" when none of them appear, then "low" or "good".
 */
export const keywordOverlap = (jobDescription, resumeText) => {
  const jdSkills = findSkills(jobDescription);
  const resume = scan(resumeText);
  const strong = namesOf([...resume].filter(([, isStrong]) => isStrong).map(([order]) => order));
  const resumeSkills = new Set([...namesOf(resume.keys()), ...withImplied(strong)]);

  const matched = jdSkills.filter((skill) => resumeSkills.has(skill));
  const missing = jdSkills.filter((skill) => !resumeSkills.has(skill));
  const coverage = jdSkills.length ? Math.round((matched.length / jdSkills.length) * 100) / 100 : null;

  return { jdSkills, matched, missing, coverage, fit: fitOf(jdSkills.length, matched.length, coverage) };
};
