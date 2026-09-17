/**
 * Resume fixtures shared by the unit tests and the template PDF test.
 *
 * `fresher` is the audit's typical fresher: two internships, three projects,
 * 22 skills, B.Tech plus Class XII. The old template printed it on two pages
 * with Education alone on the second.
 */

const SUMMARY =
  "Computer Science graduate with hands-on experience building full-stack web applications using React, " +
  "Node.js and MongoDB through two internships and several academic projects. Comfortable designing REST APIs, " +
  "writing tests and deploying on AWS. Looking for a backend or full-stack developer role.";

const ACME_BULLETS = [
  "Built 12 REST API endpoints in Node.js and Express for the order management module",
  "Reduced average API response time by 35% by adding Redis caching for product lookups",
  "Wrote Jest unit tests that raised coverage of the payments service from 48% to 81%",
  "Containerised two services with Docker and set up a GitHub Actions pipeline",
];

const BRIGHTLABS_BULLETS = [
  "Developed responsive React dashboards used by 200+ internal users",
  "Integrated a PostgreSQL reporting API and replaced manual Excel exports",
  "Fixed 30+ UI bugs reported by QA across three sprints",
];

const INTERVIEWIQ_BULLETS = [
  "AI mock interview platform with voice answers and instant feedback",
  "Implemented JWT auth, role-based access and rate limiting",
  "Deployed on AWS EC2 with Nginx and PM2; 150+ users during placement season",
];

const BAZAAR_BULLETS = [
  "Marketplace for students to buy and sell used books and electronics",
  "Built search with PostgreSQL full-text indexes and image uploads to S3",
  "Added Razorpay test-mode checkout and order tracking",
];

const CHAT_BULLETS = [
  "Group chat app with typing indicators and read receipts",
  "Scaled Socket.IO across two instances with the Redis adapter",
];

const asDescription = (lines) => lines.map((line) => `• ${line}`).join("\n");

const bullets = (entryId, lines) => lines.map((text, index) => ({ id: `${entryId}:b${index}`, text }));

/** The builder's version 1 draft, as stored in localStorage before the upgrade. */
export const fresherV1 = {
  name: "Priya Sharma",
  email: "priya.sharma@example.com",
  phone: "+91 98765 43210",
  location: "Pune, Maharashtra",
  linkedin: "linkedin.com/in/priya-sharma",
  github: "github.com/priyasharma",
  summary: SUMMARY,
  skills:
    "JavaScript, TypeScript, Python, C++, React, Next.js, Node.js, Express, MongoDB, PostgreSQL, Redis, Docker, " +
    "AWS, Git, REST APIs, gRPC, jQuery, npm, Postman, Linux, Tailwind CSS, Jest",
  experience: [
    {
      id: "e1",
      company: "Acme Technologies Pvt. Ltd.",
      role: "Software Development Intern",
      duration: "Jan 2025 – Jun 2025",
      description: asDescription(ACME_BULLETS),
    },
    {
      id: "e2",
      company: "Brightlabs Solutions",
      role: "Web Developer Intern",
      duration: "May 2024 – Jul 2024",
      description: asDescription(BRIGHTLABS_BULLETS),
    },
  ],
  projects: [
    {
      id: "p1",
      name: "InterviewIQ",
      techStack: "React, Node.js, MongoDB, Gemini API",
      github: "github.com/priyasharma/interviewiq",
      description: asDescription(INTERVIEWIQ_BULLETS),
    },
    {
      id: "p2",
      name: "Campus Bazaar",
      techStack: "Next.js, PostgreSQL, Prisma, Tailwind CSS",
      github: "github.com/priyasharma/campus-bazaar",
      description: asDescription(BAZAAR_BULLETS),
    },
    {
      id: "p3",
      name: "Realtime Chat",
      techStack: "Socket.IO, Express, Redis",
      github: "github.com/priyasharma/realtime-chat",
      description: asDescription(CHAT_BULLETS),
    },
  ],
  education: [
    {
      id: "d1",
      college: "Pune Institute of Engineering",
      degree: "B.Tech",
      branch: "Computer Science and Engineering",
      cgpa: "8.4",
      year: "2021 – 2025",
    },
    { id: "d2", college: "Kendriya Vidyalaya, Pune", degree: "Class XII (CBSE)", branch: "", cgpa: "", year: "2021" },
  ],
  targetRole: "Backend Developer",
};

/** The same resume in the version 2 shape. Settings are left to the defaults. */
export const fresherV2 = {
  contact: {
    name: "Priya Sharma",
    email: "priya.sharma@example.com",
    phone: "+91 98765 43210",
    location: "Pune, Maharashtra",
    linkedin: "linkedin.com/in/priya-sharma",
    github: "github.com/priyasharma",
    links: [],
  },
  targetRole: "Backend Developer",
  summary: SUMMARY,
  skillGroups: [
    { id: "g-languages", label: "Languages", skills: ["JavaScript", "TypeScript", "Python", "C++"] },
    {
      id: "g-frameworks",
      label: "Frameworks & Libraries",
      skills: ["React", "Next.js", "Node.js", "Express", "jQuery", "Tailwind CSS", "Jest"],
    },
    { id: "g-databases", label: "Databases", skills: ["MongoDB", "PostgreSQL", "Redis"] },
    { id: "g-cloud", label: "Cloud & DevOps", skills: ["Docker", "AWS", "Linux"] },
    { id: "g-tools", label: "Tools", skills: ["Git", "npm", "Postman"] },
    { id: "g-concepts", label: "Concepts", skills: ["REST APIs", "gRPC"] },
  ],
  experience: [
    {
      id: "e1",
      role: "Software Development Intern",
      company: "Acme Technologies Pvt. Ltd.",
      location: "Pune",
      start: "2025-01",
      end: "2025-06",
      current: false,
      dateText: "",
      bullets: bullets("e1", ACME_BULLETS),
    },
    {
      id: "e2",
      role: "Web Developer Intern",
      company: "Brightlabs Solutions",
      location: "Remote",
      start: "2024-05",
      end: "2024-07",
      current: false,
      dateText: "",
      bullets: bullets("e2", BRIGHTLABS_BULLETS),
    },
  ],
  projects: [
    {
      id: "p1",
      name: "InterviewIQ",
      techStack: "React, Node.js, MongoDB, Gemini API",
      repoUrl: "github.com/priyasharma/interviewiq",
      liveUrl: "",
      start: "",
      end: "",
      current: false,
      dateText: "",
      bullets: bullets("p1", INTERVIEWIQ_BULLETS),
    },
    {
      id: "p2",
      name: "Campus Bazaar",
      techStack: "Next.js, PostgreSQL, Prisma, Tailwind CSS",
      repoUrl: "github.com/priyasharma/campus-bazaar",
      liveUrl: "",
      start: "",
      end: "",
      current: false,
      dateText: "",
      bullets: bullets("p2", BAZAAR_BULLETS),
    },
    {
      id: "p3",
      name: "Realtime Chat",
      techStack: "Socket.IO, Express, Redis",
      repoUrl: "github.com/priyasharma/realtime-chat",
      liveUrl: "",
      start: "",
      end: "",
      current: false,
      dateText: "",
      bullets: bullets("p3", CHAT_BULLETS),
    },
  ],
  education: [
    {
      id: "d1",
      institution: "Pune Institute of Engineering",
      degree: "B.Tech",
      field: "Computer Science and Engineering",
      location: "Pune",
      start: "2021",
      end: "2025",
      current: false,
      dateText: "",
      scoreType: "cgpa",
      score: "8.4",
    },
    {
      id: "d2",
      institution: "Kendriya Vidyalaya, Pune",
      degree: "Class XII (CBSE)",
      field: "",
      location: "",
      start: "",
      end: "2021",
      current: false,
      dateText: "",
      scoreType: "percentage",
      score: "91",
    },
  ],
  certifications: [],
  achievements: [],
  positions: [],
  coursework: "",
  customSections: [],
};

/** Only a name: must never spill onto a second page, on A4 or Letter. */
export const nameOnlyV2 = { contact: { name: "Priya Sharma" } };

/** Clearly more than one page of content, for page-break checks. */
export const longV2 = {
  ...fresherV2,
  experience: [
    ...fresherV2.experience,
    {
      id: "e3",
      role: "Teaching Assistant, Data Structures",
      company: "Pune Institute of Engineering",
      location: "Pune",
      start: "2023-08",
      end: "2024-04",
      current: false,
      dateText: "",
      bullets: bullets("e3", [
        "Ran weekly lab sessions on linked lists, trees and graphs for 60 second-year students",
        "Designed 24 auto-graded programming assignments in C++ with hidden test cases",
        "Held office hours and reviewed code for a class project on hash tables",
        "Built a plagiarism check script that flagged near-duplicate submissions",
      ]),
    },
    {
      id: "e4",
      role: "Open Source Contributor",
      company: "Hacktoberfest",
      location: "Remote",
      start: "2023-10",
      end: "2023-11",
      current: false,
      dateText: "",
      bullets: bullets("e4", [
        "Merged 6 pull requests across three JavaScript libraries, including a date-parsing bug fix",
        "Added TypeScript type definitions and documentation examples for a charting package",
        "Improved the test suite of a CLI tool by covering edge cases in argument parsing",
      ]),
    },
    {
      id: "e5",
      role: "Freelance Web Developer",
      company: "Self-employed",
      location: "Pune",
      start: "2022-06",
      end: "2023-05",
      current: false,
      dateText: "",
      bullets: bullets("e5", [
        "Built and launched websites for four local businesses, including a clinic appointment form",
        "Moved a restaurant's menu site from WordPress to a static Next.js site hosted on Vercel",
        "Set up Google Analytics and search console reports so owners could track enquiries",
        "Handled domain, email and SSL setup, and wrote short guides for updating content",
      ]),
    },
  ],
  projects: [
    ...fresherV2.projects,
    {
      id: "p4",
      name: "Expense Splitter",
      techStack: "Flutter, Firebase, Cloud Functions",
      repoUrl: "github.com/priyasharma/expense-splitter",
      liveUrl: "",
      start: "",
      end: "",
      current: false,
      dateText: "",
      bullets: bullets("p4", [
        "Mobile app for hostel groups to split bills and settle up with UPI deep links",
        "Synced balances in real time with Firestore listeners and offline persistence",
        "Wrote Cloud Functions that send reminders for unsettled expenses",
        "Published to 40 beta testers through Firebase App Distribution",
      ]),
    },
    {
      id: "p5",
      name: "Traffic Sign Classifier",
      techStack: "Python, PyTorch, OpenCV",
      repoUrl: "github.com/priyasharma/traffic-signs",
      liveUrl: "",
      start: "",
      end: "",
      current: false,
      dateText: "",
      bullets: bullets("p5", [
        "Trained a convolutional network on the GTSRB dataset of 43 sign classes",
        "Reached 97% validation accuracy with data augmentation and learning-rate scheduling",
        "Built a webcam demo that classifies signs in real time with OpenCV",
        "Documented the training pipeline and results in a reproducible notebook",
      ]),
    },
    {
      id: "p6",
      name: "Library Seat Booking",
      techStack: "Spring Boot, MySQL, Thymeleaf",
      repoUrl: "github.com/priyasharma/seat-booking",
      liveUrl: "",
      start: "",
      end: "",
      current: false,
      dateText: "",
      bullets: bullets("p6", [
        "Web app for students to reserve reading-room seats in two-hour slots",
        "Prevented double bookings with row-level locking and a unique slot constraint",
        "Added an admin dashboard with daily occupancy charts for the library staff",
        "Used by the college library for one semester with 300+ registered students",
      ]),
    },
  ],
};

/** Just over one page at default spacing; "Fit to one page" should bring it back to one. */
export const nearlyOneV2 = {
  ...fresherV2,
  experience: [...fresherV2.experience, longV2.experience[2]],
};

/** Every section filled in, including the optional ones and a custom section. At most two pages. */
export const fullV2 = {
  ...fresherV2,
  certifications: [
    {
      id: "c1",
      name: "AWS Certified Cloud Practitioner",
      issuer: "Amazon Web Services",
      date: "2024-08",
      link: "https://www.credly.com/badges/example-badge",
    },
  ],
  achievements: [
    { id: "a1", text: "First place among 120 teams at the Smart India Hackathon 2024 regional round" },
    { id: "a2", text: "Solved 450+ problems on LeetCode, with a highest contest rating of 1850" },
  ],
  positions: [
    {
      id: "r1",
      role: "Technical Lead",
      organisation: "Coding Club, Pune Institute of Engineering",
      start: "2023-08",
      end: "2024-07",
      current: false,
      dateText: "",
      bullets: bullets("r1", [
        "Led a team of 8 to run 12 workshops on web development and cloud for 400+ students",
        "Organised a 24-hour campus hackathon with 60 teams and 5 sponsors",
      ]),
    },
  ],
  coursework:
    "Data Structures and Algorithms, Operating Systems, Database Management Systems, Computer Networks, Object-Oriented Programming",
  customSections: [
    {
      id: "x1",
      title: "Volunteering",
      items: [{ id: "x1:i0", text: "Taught weekly coding classes to 30 school students with a local NGO" }],
    },
  ],
};
