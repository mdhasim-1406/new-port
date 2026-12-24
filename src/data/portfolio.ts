import type { ProjectId } from '../types/scene';

export interface ProofMetric {
  value: string;
  label: string;
}

export interface CapabilityPillar {
  index: string;
  title: string;
  description: string;
  tools: string[];
}

export interface ToolboxRow {
  category: string;
  items: string[];
}

export interface ProjectLink {
  label: string;
  href: string;
}

export interface PortfolioProject {
  id: ProjectId;
  index: string;
  title: string;
  subtitle: string;
  summary: string;
  problem: string;
  architecture: string[];
  metrics: string[];
  stack: string[];
  links: ProjectLink[];
  repoStatus?: string;
}

export interface ProcessPrinciple {
  index: string;
  title: string;
  detail: string;
}

export interface GlanceItem {
  label: string;
  value: string;
  href?: string;
  download?: string;
  secondaryLink?: {
    label: string;
    href: string;
  };
}

export const PROFILE = {
  monogram: 'MOHAMED HASIM',
  fullName: 'Mohamed Hasim H',
  eyebrow: 'AI ENGINEER · FULL-STACK SYSTEMS · CHENNAI',
  headline: 'AI engineer who ships the whole stack.',
  subcopy:
    'LLM agents, retrieval and calibrated forecasting models, paired with the schemas, APIs, and interfaces that put them into production.',
  email: 'mohamedhasim220@gmail.com',
  githubUrl: 'https://github.com/mdhasim-1406',
  linkedinUrl: 'https://linkedin.com/in/mohamed-hasim014062005',
  resumeUrl: '/Mohamed_Hasim_Resume.pdf',
  location: 'Chennai, India',
  colophon: 'Mohamed Hasim H — Modelled in Blender and Sculta, rendered with three.js.',
} as const;

export const PROOF_METRICS: ProofMetric[] = [
  {
    value: '4,000+',
    label: 'Participants · 1st of 220 finalists (IBM Naan Mudhalvan)',
  },
  {
    value: '7,095',
    label: 'Daily CAMS records modeled across 5 Indian cities',
  },
  {
    value: '5',
    label: 'Cities with their own forecast model',
  },
  {
    value: 'Live CI',
    label: 'AirCast deployed with GitHub Actions & Pandera checks',
  },
];

export const CAPABILITIES: CapabilityPillar[] = [
  {
    index: '01',
    title: 'LLM retrieval & agents',
    description:
      'Retrieval-augmented generation with FAISS, deterministic tool calling, multi-agent orchestration, and schema-validated structured outputs.',
    tools: ['LangChain', 'Hugging Face', 'FAISS', 'OpenAI', 'Ollama'],
  },
  {
    index: '02',
    title: 'Machine learning & forecasting',
    description:
      'Time-series forecasting with LightGBM, quantile regression, and conformal calibration, backed by MLflow experiment tracking.',
    tools: ['LightGBM', 'scikit-learn', 'PyTorch', 'Pandas', 'MLflow'],
  },
  {
    index: '03',
    title: 'Full-stack delivery',
    description:
      'End-to-end ownership from relational schema design and RBAC authentication to automated integration tests and containerized deployment.',
    tools: ['FastAPI', 'Node.js', 'PostgreSQL', 'Prisma', 'Redis', 'React', 'Docker'],
  },
  {
    index: '04',
    title: 'Interactive 3D web systems',
    description:
      'Scroll-driven WebGL worlds modelled in Blender, compressed with Meshopt and rendered with three.js, with reduced-motion discipline.',
    tools: ['Three.js', 'GLSL', 'Blender', 'Sculta'],
  },
];

export const TOOLBOX_ROWS: ToolboxRow[] = [
  {
    category: 'Machine Learning',
    items: [
      'scikit-learn',
      'LightGBM',
      'PyTorch',
      'Pandas',
      'MLflow',
      'Pandera',
      'Conformal calibration',
      'Time-series forecasting',
    ],
  },
  {
    category: 'LLMs & Agents',
    items: [
      'LangChain',
      'Hugging Face Transformers',
      'OpenAI',
      'Ollama',
      'FAISS / RAG',
      'Tool calling',
      'Multi-agent orchestration',
      'Structured outputs',
    ],
  },
  {
    category: 'Languages & Web',
    items: ['Python', 'TypeScript', 'JavaScript', 'SQL', 'FastAPI', 'Node.js', 'Express', 'Django', 'React', 'REST APIs'],
  },
  {
    category: 'Data & Architecture',
    items: ['PostgreSQL', 'Prisma ORM', 'SQLAlchemy', 'Redis', 'Relational schema design', 'API architecture'],
  },
  {
    category: 'Delivery',
    items: ['Git & GitHub', 'Linux', 'Docker', 'GitHub Actions', 'Streamlit', 'Pytest', 'Jest', 'Supertest', 'JWT', 'RBAC'],
  },
];

export const PROJECTS: PortfolioProject[] = [
  {
    id: 'aircast',
    index: '01',
    title: 'AirCast',
    subtitle: 'Calibrated PM2.5 forecasting across five Indian cities',
    summary:
      'Multi-city air quality forecasting pipeline with quantile prediction intervals and automated CI data checks, live on Streamlit Community Cloud.',
    problem:
      'Point-estimate air quality models hide forecast uncertainty during sharp seasonal pollution spikes across heterogeneous Indian urban stations.',
    architecture: [
      'Ingested and validated 7,095 daily CAMS-derived atmospheric records across 5 Indian cities using chronological train/validation splits.',
      'Benchmarked deterministic statistical baselines prior to training gradient-boosted LightGBM models.',
      'Applied quantile regression paired with conformal calibration to produce calibrated prediction intervals.',
      'Tracked experiments and versioned model artifacts with MLflow; automated Pandera data-quality checks via GitHub Actions.',
    ],
    metrics: [
      '7,095 daily records across 5 cities',
      'Calibrated conformal prediction intervals',
      'Live Streamlit deployment + CI pipeline',
    ],
    stack: ['LightGBM', 'scikit-learn', 'Pandas', 'MLflow', 'Pandera', 'FastAPI', 'Streamlit', 'GitHub Actions'],
    links: [
      { label: 'Live demo', href: 'https://aircast-bo3nb8aaby9zrygipewbrn.streamlit.app/' },
      { label: 'Source on GitHub', href: 'https://github.com/mdhasim-1406/aircast' },
    ],
  },
  {
    id: 'fraudshield',
    index: '02',
    title: 'FraudShield AI',
    subtitle: 'Hackathon winner, since rebuilt as an explainable review workbench',
    summary:
      'A local, observe-only workbench for transaction risk. It scores an event, shows which earlier activity mattered and recommends an action. It never moves money.',
    problem:
      'When analysts can review only a small share of transactions, the model has to find more fraud without growing their queue, and say why it flagged each one.',
    architecture: [
      'A YAML rule engine with a restricted expression parser sits beside the models.',
      'Point-in-time velocity features feed an Isolation Forest and LightGBM, explained with TreeSHAP.',
      'Graph evidence over shared device, IP and merchant tokens raises shadow alerts.',
      'A background investigation report retrieves similar prior cases with FAISS.',
      'Served by FastAPI with Pydantic schemas, with a Gradio analyst console.',
    ],
    metrics: [
      '1st place of 220 finalists, IBM Naan Mudhalvan (original build)',
      'Explainable scores: rules, behaviour and graph evidence',
      'Benchmarked on synthetic data only, stated as such',
    ],
    stack: ['Python', 'FastAPI', 'Pydantic', 'LightGBM', 'scikit-learn', 'FAISS', 'Gradio'],
    links: [{ label: 'Source on GitHub', href: 'https://github.com/mdhasim-1406/Fraud-shield-AI' }],
  },
  {
    id: 'helpdesk',
    index: '03',
    title: 'HelpDesk Pro',
    subtitle: 'Ticketing and support API, built solo as an intern at Adroit Technologies',
    summary:
      'Internal ticketing and support API owned end-to-end—from relational schema and 4-role RBAC to integration tests—delivered in three days.',
    problem:
      'Internal support workflows needed strict role separation, token security, and abuse protection without sacrificing delivery speed.',
    architecture: [
      'Owned requirements scoping, stack selection, PostgreSQL relational schema design, and REST API contracts solo.',
      'Implemented four-role RBAC, JWT refresh-token rotation, endpoint rate limiting, and schema-level input sanitization.',
      'Authored a 9-test automated Jest and Supertest integration suite covering auth flows, role permissions, and payload validation, plus handover docs.',
    ],
    metrics: [
      'Delivered solo end-to-end in 3 days',
      '4-role RBAC + JWT refresh-token rotation',
      '9 Jest & Supertest auth/permission integration tests',
    ],
    stack: ['Node.js', 'Express', 'PostgreSQL', 'Prisma ORM', 'JWT', 'Jest', 'Supertest'],
    links: [],
    repoStatus: 'Private internship repository — architecture walkthrough available on request',
  },
  {
    id: 'kreatiq',
    index: '04',
    title: 'KREAT-IQ',
    subtitle: 'A personal agent harness, in active development',
    summary:
      'A command-line and web harness that runs a coding agent inside a project folder, with tools, reusable skills, memory and a headless mode for scripts.',
    problem: 'An agent is only useful if you can point it at real work, see every tool call it makes and keep what it learned.',
    architecture: [
      'An agent loop with workspace-scoped tools, skills and memory, and an execution policy.',
      'A headless run command with text, JSON and streaming output for scripts and CI.',
      'A web dashboard and server, plus an Agent Client Protocol mode for editors.',
      'Works with hosted OpenAI-compatible endpoints and local models. Some parts are adapted from the MIT-licensed Hermes Agent by Nous Research.',
    ],
    metrics: ['Wrote this world’s soundscape: turn the sound on', 'Headless, terminal and web interfaces', 'Skills and memory that persist between sessions'],
    stack: ['Python', 'LLM Agents', 'Ollama', 'OpenAI-compatible APIs'],
    links: [],
    repoStatus: 'Private repository, walkthrough available on request',
  },
  {
    id: 'aegis',
    index: '05',
    title: 'AEGIS',
    subtitle: 'Reliability layer for open-source agent harnesses',
    summary:
      'Active final-year research: architecture and evaluation harness underway for reliable tool execution on small language models.',
    problem:
      'Small language models frequently drift on multi-step tool calls when context budgets tighten or intermediate tool responses fail.',
    architecture: [
      'Designing deterministic context-budget managers, explicit tool-execution policy gates, and structured state retention.',
      'Building failure-recovery loops and reproducible evaluation harnesses tailored to constrained-context open-weights models.',
    ],
    metrics: [
      'Active final-year research (2026–2027)',
      'Policy-gated tool execution & state retention',
      'Evaluation harness & failure-mode taxonomy underway',
    ],
    stack: ['Python', 'LLM Agents', 'Ollama', 'Evaluation Harnesses'],
    links: [],
    repoStatus: 'Active research repository — technical note available on request',
  },
];

export const PROCESS_PRINCIPLES: ProcessPrinciple[] = [
  {
    index: '01',
    title: 'Scope failure modes & latency budgets first',
    detail: 'Define hard constraints, edge-case failure paths, and p95 latency targets before choosing models or frameworks.',
  },
  {
    index: '02',
    title: 'Benchmark a simple deterministic baseline before reaching for an LLM',
    detail: 'Establish a measurable heuristic or classical baseline so every added model layer proves real lift.',
  },
  {
    index: '03',
    title: 'Schema-first API & data contracts',
    detail: 'Strict typing end-to-end across SQL schemas, Pydantic/TypeScript validators, and structured model outputs.',
  },
  {
    index: '04',
    title: 'Automated evaluations, calibration & integration tests',
    detail: 'Verify retrieval accuracy, conformal intervals, RBAC boundaries, and regressions automatically.',
  },
  {
    index: '05',
    title: 'Observable, CI-gated deployment',
    detail: 'Ship behind automated data-quality checks, clear handover docs, and reproducible build pipelines.',
  },
];

export const AT_A_GLANCE: GlanceItem[] = [
  {
    label: 'Experience',
    value: 'Backend Engineering Intern, Adroit Technologies · 1st Place, IBM Naan Mudhalvan Hackathon (220 finalists)',
  },
  {
    label: 'Education',
    value: 'B.Tech Information Technology, Aalim Muhammed Salegh College of Engineering · Expected 2027 · CGPA 8.21 / 10',
  },
  {
    label: 'Location',
    value: 'Chennai, India',
  },
  {
    label: 'Availability',
    value: 'Targeting AI Engineering & Full-Stack Software Engineering roles',
  },
  {
    label: 'Résumé',
    value: 'Download PDF',
    href: PROFILE.resumeUrl,
    download: 'Mohamed_Hasim_Resume.pdf',
  },
  {
    label: 'Online',
    value: 'GitHub',
    href: PROFILE.githubUrl,
    secondaryLink: {
      label: 'LinkedIn',
      href: PROFILE.linkedinUrl,
    },
  },
];
