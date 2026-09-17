/**
 * A catalogue of common skills, used to group skills under headings like
 * "Languages" and to suggest skills while typing.
 *
 * Grouping never rewrites what the user typed: "gRPC" stays "gRPC", "npm"
 * stays "npm". The catalogue only decides which heading a skill sits under.
 */

const CATALOG = [
  [
    "Languages",
    [
      "JavaScript", "TypeScript", "Python", "Java", "C", "C++", "C#", "Go", "Rust", "Kotlin", "Swift", "Dart",
      "PHP", "Ruby", "R", "Scala", "SQL", "HTML", "CSS", "Bash", "MATLAB", "Elixir", "Haskell", "Perl", "Lua",
      "Solidity", "Objective-C", "Julia", "Assembly",
    ],
  ],
  [
    "Frameworks & Libraries",
    [
      "React", "React Native", "Next.js", "Angular", "Vue.js", "Nuxt.js", "Svelte", "Node.js", "Express", "NestJS",
      "Django", "Flask", "FastAPI", "Spring Boot", "Spring", "Hibernate", ".NET", "ASP.NET", "Laravel",
      "Ruby on Rails", "Flutter", "Electron", "jQuery", "Bootstrap", "Tailwind CSS", "Material UI", "Redux",
      "GraphQL", "Socket.IO", "Prisma", "Mongoose", "Sequelize", "TensorFlow", "PyTorch", "Keras", "scikit-learn",
      "Pandas", "NumPy", "Matplotlib", "OpenCV", "LangChain", "Hugging Face", "Streamlit", "Three.js", "D3.js",
      "Jest", "Mocha", "JUnit", "PyTest", "Selenium", "Cypress", "Playwright", "Phoenix",
    ],
  ],
  [
    "Databases",
    [
      "MySQL", "PostgreSQL", "MongoDB", "SQLite", "Redis", "Oracle", "SQL Server", "MariaDB", "Firebase",
      "Firestore", "Supabase", "DynamoDB", "Cassandra", "Elasticsearch", "Neo4j", "Snowflake", "BigQuery",
    ],
  ],
  [
    "Cloud & DevOps",
    [
      "AWS", "Azure", "Google Cloud", "Docker", "Kubernetes", "Terraform", "Ansible", "Jenkins", "GitHub Actions",
      "GitLab CI", "CI/CD", "Linux", "Nginx", "Apache", "Vercel", "Netlify", "Heroku", "Cloudflare", "Kafka",
      "RabbitMQ", "Prometheus", "Grafana", "Helm", "Serverless", "AWS Lambda", "EC2", "S3",
    ],
  ],
  [
    "Tools",
    [
      "Git", "GitHub", "GitLab", "Bitbucket", "npm", "Yarn", "Webpack", "Vite", "Babel", "ESLint", "Maven",
      "Gradle", "Postman", "Swagger", "Jira", "Confluence", "Figma", "VS Code", "IntelliJ IDEA", "Android Studio",
      "Xcode", "Jupyter", "Excel", "Power BI", "Tableau", "Notion", "Trello",
    ],
  ],
  [
    "Concepts",
    [
      "REST APIs", "gRPC", "WebSockets", "Microservices", "System Design", "Data Structures", "Algorithms", "OOP",
      "DBMS", "Operating Systems", "Computer Networks", "Machine Learning", "Deep Learning", "NLP",
      "Computer Vision", "Generative AI", "Agile", "Scrum", "Unit Testing", "TDD", "Authentication", "JWT", "OAuth",
      "Responsive Design", "Accessibility",
    ],
  ],
];

const OTHER = "Other";

/** Spelling variants people commonly type, mapped to a catalogue entry. */
const ALIASES = {
  nodejs: "Node.js",
  node: "Node.js",
  reactjs: "React",
  nextjs: "Next.js",
  vuejs: "Vue.js",
  vue: "Vue.js",
  nuxt: "Nuxt.js",
  expressjs: "Express",
  mongo: "MongoDB",
  postgres: "PostgreSQL",
  mssql: "SQL Server",
  golang: "Go",
  js: "JavaScript",
  ts: "TypeScript",
  py: "Python",
  cpp: "C++",
  csharp: "C#",
  k8s: "Kubernetes",
  gcp: "Google Cloud",
  googlecloudplatform: "Google Cloud",
  amazonwebservices: "AWS",
  restapi: "REST APIs",
  rest: "REST APIs",
  restful: "REST APIs",
  restfulapis: "REST APIs",
  tailwind: "Tailwind CSS",
  sklearn: "scikit-learn",
  html5: "HTML",
  css3: "CSS",
  ml: "Machine Learning",
  dl: "Deep Learning",
  dsa: "Data Structures",
  oops: "OOP",
  websocket: "WebSockets",
  genai: "Generative AI",
};

export const GROUP_LABELS = Object.freeze([...CATALOG.map(([label]) => label), OTHER]);

/** "Node.js", "node js" and "NODEJS" all compare equal. */
const normKey = (value) => value.toLowerCase().replace(/[\s._-]+/g, "");

const ALL_SKILLS = CATALOG.flatMap(([, skills]) => skills);

const GROUP_BY_KEY = new Map(
  CATALOG.flatMap(([label, skills]) => skills.map((skill) => [normKey(skill), label]))
);

for (const [alias, skill] of Object.entries(ALIASES)) {
  GROUP_BY_KEY.set(alias, GROUP_BY_KEY.get(normKey(skill)));
}

/** Group typed skills under catalogue headings, in catalogue order, dropping duplicates. */
export const categoriseSkills = (skills) => {
  const seen = new Set();
  const groups = new Map();

  for (const raw of Array.isArray(skills) ? skills : []) {
    if (typeof raw !== "string") continue;

    const skill = raw.trim();
    const key = normKey(skill);

    if (!skill || seen.has(key)) continue;

    seen.add(key);

    const label = GROUP_BY_KEY.get(key) ?? OTHER;

    if (!groups.has(label)) groups.set(label, []);
    groups.get(label).push(skill);
  }

  return GROUP_LABELS.filter((label) => groups.has(label)).map((label) => ({ label, skills: groups.get(label) }));
};

/** Catalogue skills starting with what was typed, minus ones already added. */
export const suggestSkills = (prefix, existing = [], limit = 8) => {
  const query = typeof prefix === "string" ? normKey(prefix) : "";

  if (!query) return [];

  const taken = new Set(existing.filter((skill) => typeof skill === "string").map(normKey));

  return ALL_SKILLS.filter((skill) => {
    const key = normKey(skill);
    return !taken.has(key) && key.startsWith(query);
  }).slice(0, limit);
};
