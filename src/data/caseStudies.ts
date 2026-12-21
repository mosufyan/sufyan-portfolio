/**
 * Generic case studies for the public portfolio.
 * Wording stays at the level already published in the experience timeline.
 * No internal metrics, hostnames, schemas, or unpublished system design.
 */

export type CaseStudyTone = 'indigo' | 'teal' | 'violet' | 'amber' | 'emerald' | 'rose';

export interface CaseStudyStage {
  emoji: string;
  label: string;
  hint: string;
  tone: CaseStudyTone;
}

export interface CaseStudyPoint {
  title: string;
  detail: string;
}

export interface CaseStudyDecision {
  choice: string;
  why: string;
  tradeoff: string;
}

export interface CaseStudy {
  id: string;
  title: string;
  employer: string;
  period: string;
  problem: string;
  situation: string;
  approach: string;
  role: string;
  outcome: string;
  /** What made the problem hard. */
  challenges: CaseStudyPoint[];
  /** What Mohammed built or led, from the published experience. */
  delivered: CaseStudyPoint[];
  boundary: string;
  stack: string[];
  flow: string[];
  stages: CaseStudyStage[];
  /** Mermaid flowchart. Classes match the architecture diagrams. */
  flowchart: string;
  /** Mermaid sequence of the published workflow. */
  sequence: string;
  /** Layered Mermaid flowchart (one subgraph per layer) of the standard pattern for this kind of system. */
  architecture: string;
  /** How this kind of system grows with load. Qualitative: no figures. */
  scale: CaseStudyPoint[];
  /** How it keeps serving when a part fails. */
  availability: CaseStudyPoint[];
  /** Mermaid sequence of the degraded path. */
  failure: string;
  decisions: CaseStudyDecision[];
  security: CaseStudyPoint[];
  impact: string[];
}

export const CASE_STUDY_BOUNDARY =
  'Details are generalized because the underlying systems are internal.';

/** Shown with the architecture views, which describe patterns rather than internal designs. */
export const CASE_STUDY_PATTERN_NOTE =
  'These views show the standard industry patterns for this kind of system, at the level of the published work. They are not internal designs.';

export const CASE_STUDIES: CaseStudy[] = [
  {
    id: 'security-data-platform',
    title: 'Security data platform',
    employer: 'Cisco Systems Inc.',
    period: 'Aug 2026 — Present',
    problem:
      'Security teams needed one governed, shared home for security data that everyone could build on.',
    situation:
      'Project Atlas is a unified, governed foundation for the Cisco Security & Trust Organization: it consolidates shared services, standardizes data, and lets teams build, automate and innovate with confidence. The security data platform sits at its core and has to take in large volumes of structured and unstructured security data without losing trust in any of it.',
    approach:
      'Build it as production software, not a one-off data project. APIs and pipelines ingest, process and manage the data; Python and Databricks handle the processing; S3, Redshift and BigQuery store and serve it; and containerized services run on Kubernetes across AWS, Azure and GCP, released through CI/CD. The work follows a Minimum Viable Architecture: a small, solid core first, then growth.',
    role:
      'Software Engineer in Cisco STO CTO Operations, owning features end to end: development, infrastructure improvements, and integration with enterprise data systems, within a globally distributed team.',
    outcome:
      'The STO data platform launched as part of Project Atlas, and its delivery was formally recognized. Teams now have one governed foundation to build on.',
    challenges: [
      { title: 'Volume and variety', detail: 'Structured records and unstructured content arrive in large volumes, and the same teams need to use both.' },
      { title: 'Trust before convenience', detail: 'Security decisions depend on this data, so governance and a consistent structure have to be built in from the start.' },
      { title: 'One platform, three clouds', detail: 'The same services have to be deployed and operated on AWS, Azure and GCP.' },
    ],
    delivered: [
      { title: 'APIs and data pipelines', detail: 'Designed and built the interfaces and pipelines that ingest, process and manage security data.' },
      { title: 'Platform core', detail: 'Built and tuned software for the Minimum Viable Architecture, with a focus on code quality, system design and performance.' },
      { title: 'Production infrastructure', detail: 'Deployed and operated containerized services with Docker, Kubernetes and CI/CD.' },
      { title: 'Enterprise integration', detail: 'Connected the platform to enterprise data systems together with a globally distributed team.' },
    ],
    boundary: CASE_STUDY_BOUNDARY,
    stack: ['Python', 'Databricks', 'APIs', 'S3', 'Redshift', 'BigQuery', 'Kubernetes'],
    flow: ['Security data', 'Ingest and standardize', 'Governed platform', 'APIs for teams'],
    stages: [
      { emoji: '🗂️', label: 'Security data', hint: 'Structured and unstructured records the platform is built to manage', tone: 'indigo' },
      { emoji: '🔁', label: 'Ingest and standardize', hint: 'Pipelines bring data in and put it on a shared footing', tone: 'teal' },
      { emoji: '🛡️', label: 'Governed platform', hint: 'A shared foundation teams can build on', tone: 'emerald' },
      { emoji: '🔌', label: 'APIs for teams', hint: 'Published interfaces for services that use the platform', tone: 'violet' },
    ],
    flowchart: `flowchart LR
  S["🗂️ Security data"] --> I["🔁 Ingest and standardize"]
  I --> G["🛡️ Governed platform"]
  G --> A["🔌 APIs for teams"]
  G --> C["☁️ S3 · Redshift · BigQuery"]
  P["🐍 Python · Databricks · Kubernetes"] --> I
  P --> G
  class S visitor
  class I client
  class G data
  class A app
  class C edge
  class P ai`,
    sequence: `sequenceDiagram
  autonumber
  actor T as STO team
  participant API as Platform API
  participant Pipe as Ingest pipeline
  participant Gov as Governed data
  T->>API: Request a platform service
  API->>Pipe: Ingest and standardize
  Pipe->>Gov: Store on the shared foundation
  Gov-->>API: Governed result
  API-->>T: Service response`,
    architecture: `flowchart LR
  subgraph SRC["🗂️ Sources"]
    direction TB
    S1["Security tools and logs"]
    S2["Cloud and asset inventories"]
  end
  subgraph ING["🔁 Ingestion"]
    direction TB
    L["Durable landing zone"]
    J["Pipeline jobs on Databricks"]
  end
  subgraph LAKE["🛡️ Governed lakehouse"]
    direction TB
    R["Raw layer"]
    N["Standardized layer"]
    C["Curated datasets"]
  end
  subgraph SERVE["🔌 Serving"]
    direction TB
    API["Stateless APIs on Kubernetes"]
    WH["Warehouses: Redshift · BigQuery"]
  end
  O["📈 Metrics, logs and alerts"]
  S1 --> L
  S2 --> L
  L --> J --> R --> N --> C
  C --> API
  C --> WH
  J -.-> O
  API -.-> O
  class S1,S2 visitor
  class L,J client
  class R,N,C data
  class API app
  class WH edge
  class O obs`,
    scale: [
      { title: 'Decoupled ingestion', detail: 'Sources write to a durable landing zone, so a burst from one source queues up instead of slowing the others.' },
      { title: 'Elastic compute', detail: 'Pipeline jobs run on autoscaling clusters that grow with the backlog and shrink when it clears.' },
      { title: 'Partitioned, incremental processing', detail: 'Data is partitioned by source and time, and each run processes only what changed since the last checkpoint.' },
      { title: 'Stateless serving', detail: 'APIs keep no session state, so Kubernetes adds replicas behind the load balancer as demand rises.' },
    ],
    availability: [
      { title: 'Checkpointed, idempotent jobs', detail: 'A failed run restarts from its last checkpoint, and replaying a batch never creates duplicates.' },
      { title: 'Atomic table commits', detail: 'Readers see the previous complete version until a new one is committed, never a half-written table.' },
      { title: 'Replicated across zones', detail: 'API replicas and storage span availability zones, with health checks that route around unhealthy instances.' },
      { title: 'Quarantine, not stop', detail: 'Records that fail validation are set aside for review while the rest of the batch continues.' },
    ],
    failure: `sequenceDiagram
  autonumber
  participant Src as Source system
  participant Land as Landing zone
  participant Job as Pipeline job
  participant Lake as Governed lakehouse
  participant Ops as On-call alerts
  Src->>Land: Deliver a new batch
  Job->>Land: Read the batch
  alt Record fails validation
    Job->>Land: Quarantine the record for review
    Job->>Ops: Raise a data-quality alert
  else Batch is valid
    Job->>Lake: Commit the new version atomically
  end
  Note over Job,Lake: A crashed run resumes from its last checkpoint
  Job->>Lake: Replay without duplicates`,
    decisions: [
      {
        choice: 'Layered lakehouse over point-to-point feeds',
        why: 'Raw, standardized and curated layers give every team the same governed copy instead of private extracts.',
        tradeoff: 'More upfront modelling work before a new source is useful.',
      },
      {
        choice: 'Batch-first with incremental runs',
        why: 'Security analytics tolerates short delays, and incremental batches are simpler to replay and audit than always-on streams.',
        tradeoff: 'Data is near-real-time rather than instant.',
      },
      {
        choice: 'APIs in front of the data',
        why: 'Teams depend on a stable contract, so storage and schemas can evolve behind it.',
        tradeoff: 'The API layer has to be versioned and kept backward compatible.',
      },
    ],
    security: [
      { title: 'Central access control', detail: 'Catalog-level permissions decide who can read which datasets and columns.' },
      { title: 'Encryption everywhere', detail: 'Data is encrypted at rest and in transit.' },
      { title: 'Lineage and audit', detail: 'Every dataset traces back to its source, and access is logged.' },
      { title: 'Least-privilege workloads', detail: 'Jobs and services run with narrowly scoped identities, and secrets come from a managed store.' },
    ],
    impact: [
      'One governed foundation instead of many private copies of security data.',
      'Teams build on published APIs and curated datasets rather than raw feeds.',
      'Recognized for delivery on the platform launch.',
    ],
  },
  {
    id: 'vulnerability-orchestration',
    title: 'Vulnerability orchestration',
    employer: 'HCL America Inc./HCLTech',
    period: 'Oct 2024 — Aug 2026',
    problem:
      'Vulnerability scans had to be scheduled, run and collected across global, multi-cloud infrastructure from one place.',
    situation:
      'At enterprise scale, running a scan is the easy part. The hard part is deciding what runs when, following long scans to the end, and bringing every result back in a form people can query. The platform takes on that whole path, from schedule to ingested result, across global infrastructure.',
    approach:
      'Treat scanning as an orchestration problem. Async Python coordinates Tenable scanner plugins, so many long-running scans can be in flight together. AWS S3 and DynamoDB hold results and state, and DuckDB answers follow-up questions on the ingested data without a separate warehouse.',
    role:
      'Technical Manager/Architect on the Cisco account, accountable for both the architecture and the delivery.',
    outcome:
      'Scan scheduling, execution and result ingestion now run through one multi-cloud platform. Four consecutive quarterly awards recognized the architecture and delivery work of this period.',
    challenges: [
      { title: 'Long-running work', detail: 'Scans take time and depend on outside systems, so the platform must track each one reliably from start to finish.' },
      { title: 'Many environments', detail: 'Global, multi-cloud infrastructure means different networks, accounts and limits behind a single schedule.' },
      { title: 'Results people can use', detail: 'Raw scanner output only helps once it is collected, consistent and easy to query.' },
    ],
    delivered: [
      { title: 'Platform architecture', detail: 'Designed the orchestration platform end to end, from scan scheduling to result ingestion.' },
      { title: 'Scanner integration', detail: 'Integrated Tenable scanner plugins with an async Python core.' },
      { title: 'Storage and analysis', detail: 'Combined S3, DynamoDB and DuckDB so results are kept, tracked and queried with little to operate.' },
      { title: 'Technical leadership', detail: 'Led architecture and delivery on the account through four consecutive award-winning quarters.' },
    ],
    boundary: CASE_STUDY_BOUNDARY,
    stack: ['Python', 'Tenable', 'AWS S3', 'DynamoDB', 'DuckDB'],
    flow: ['Scan request', 'Schedule and execute', 'Ingest results', 'Result tracking'],
    stages: [
      { emoji: '📝', label: 'Scan request', hint: 'A scan needs to be scheduled across cloud environments', tone: 'indigo' },
      { emoji: '⏱️', label: 'Schedule and execute', hint: 'Async Python coordinates Tenable scan work', tone: 'amber' },
      { emoji: '📥', label: 'Ingest results', hint: 'Results land in S3 and DynamoDB for lookup', tone: 'teal' },
      { emoji: '📊', label: 'Result tracking', hint: 'DuckDB supports follow-up queries on ingested results', tone: 'emerald' },
    ],
    flowchart: `flowchart LR
  R["📝 Scan request"] --> Q["⏱️ Schedule and execute"]
  Q --> T["🔎 Tenable scanners"]
  T --> I["📥 Ingest results"]
  I --> S["🪣 AWS S3"]
  I --> D["🗃️ DynamoDB"]
  S --> K["📊 DuckDB tracking"]
  D --> K
  class R visitor
  class Q app
  class T gate
  class I client
  class S data
  class D data
  class K obs`,
    sequence: `sequenceDiagram
  autonumber
  actor O as Security operations
  participant Orch as Orchestrator
  participant Scan as Tenable
  participant Store as S3 and DynamoDB
  participant Q as DuckDB
  O->>Orch: Request a scan
  Orch->>Scan: Schedule and execute
  Scan-->>Orch: Scan results
  Orch->>Store: Ingest results
  O->>Q: Track ingested results
  Q-->>O: Result view`,
    architecture: `flowchart LR
  subgraph REQ["📝 Requests"]
    direction TB
    SCH["Recurring schedules"]
    ADH["On-demand scans"]
  end
  subgraph CTL["⏱️ Control plane"]
    direction TB
    Q["Work queue"]
    W["Async Python workers"]
    ST["Scan state in DynamoDB"]
  end
  subgraph SCN["🔎 Scanners"]
    direction TB
    T["Tenable scanners per cloud"]
  end
  subgraph RES["📥 Results"]
    direction TB
    S3["Raw results in S3"]
    DK["DuckDB analysis"]
  end
  O["📈 Metrics, logs and alerts"]
  SCH --> Q
  ADH --> Q
  Q --> W
  W <--> ST
  W --> T
  T --> W
  W --> S3 --> DK
  W -.-> O
  class SCH,ADH visitor
  class Q,W app
  class ST,S3 data
  class T gate
  class DK ai
  class O obs`,
    scale: [
      { title: 'Async I/O workers', detail: 'Scans are mostly waiting on remote APIs, so each async worker keeps many scans in flight at once.' },
      { title: 'Queue-based load leveling', detail: 'Schedules and ad-hoc requests go through a queue, so a surge waits its turn instead of overloading scanners.' },
      { title: 'Work partitioned by cloud', detail: 'Work is split by cloud account and region, so capacity is added where the load is.' },
      { title: 'Serverless analysis', detail: 'Results are stored as files in object storage and queried in place with DuckDB, with no cluster to size.' },
    ],
    availability: [
      { title: 'Durable scan state', detail: 'Each scan records its progress, so a restarted worker picks up where the last one stopped.' },
      { title: 'Backoff with jitter', detail: 'Rate limits and transient errors are retried with growing, randomized delays instead of hammering the API.' },
      { title: 'Bulkheads per cloud', detail: 'An outage in one cloud stalls only its own work, not the rest of the schedule.' },
      { title: 'Idempotent ingestion', detail: 'Results are keyed by scan, so a repeated delivery overwrites rather than duplicates.' },
    ],
    failure: `sequenceDiagram
  autonumber
  participant Q as Work queue
  participant W as Worker
  participant T as Tenable
  participant St as Scan state
  Q->>W: Lease a scan job
  W->>T: Launch the scan
  T-->>W: Rate limited
  loop Until accepted or out of retries
    W->>T: Retry after backoff with jitter
  end
  W->>St: Record progress
  Note over W,St: If the worker dies, the lease expires
  Q->>W: Another worker resumes from saved state`,
    decisions: [
      {
        choice: 'Async Python over a thread per scan',
        why: 'Most of the time is spent waiting on scanner APIs, which cooperative concurrency handles cheaply.',
        tradeoff: 'Every call has to be non-blocking, or one slow call holds up the loop.',
      },
      {
        choice: 'Key-value store for scan state',
        why: 'Lookups are by scan and status, which a managed key-value store serves with no database to operate.',
        tradeoff: 'Cross-scan reporting happens in the analysis layer, not in the state store.',
      },
      {
        choice: 'DuckDB over a standing warehouse',
        why: 'Follow-up questions run directly on stored result files.',
        tradeoff: 'Suited to analysis on demand rather than many concurrent dashboard users.',
      },
    ],
    security: [
      { title: 'Per-cloud scoped roles', detail: 'Workers assume narrowly scoped, short-lived roles in each cloud.' },
      { title: 'Managed secrets', detail: 'Scanner credentials live in a secret manager, never in code or config files.' },
      { title: 'Encrypted results', detail: 'Findings are sensitive, so result storage is encrypted and access-controlled.' },
      { title: 'Audit trail', detail: 'Who requested which scan, and when, is recorded.' },
    ],
    impact: [
      'One orchestration path for scans across clouds.',
      'Consistent, queryable results instead of per-scanner exports.',
      'Four consecutive quarterly awards for architecture and delivery.',
    ],
  },
  {
    id: 'security-graph-analytics',
    title: 'Security graph analytics',
    employer: 'HCL America Inc./HCLTech',
    period: 'Dec 2023 — Sep 2024',
    problem:
      'Valuable security-graph data was out of reach for analysts who work in SQL.',
    situation:
      'A security graph is excellent at showing how assets, findings and owners connect, but it speaks its own query language. Analytics teams work in SQL against a relational warehouse. The work bridges the two, and keeps the graph current enough to be trusted in an audit.',
    approach:
      'Solve access and freshness together. A Django REST service runs graph queries as async jobs and exposes Wiz and Tenable findings. A translation library turns J1QL into SQL, so graph data can be queried against a relational warehouse. Five ingestion pipelines feed the graph: Wiz, ServiceNow/ESP, Symphony/Tenable, fixed findings, and plugin metadata.',
    role:
      'Senior Technical Lead, leading the engineering of the API, the translation library and the ingestion pipelines.',
    outcome:
      'Analysts gained SQL-native analytics over graph-origin vulnerability data, backed by five live pipelines that keep the graph continuously current and audit-ready.',
    challenges: [
      { title: 'Two query worlds', detail: 'Graph queries follow relationships while SQL joins tables, so translation has to preserve meaning and not just syntax.' },
      { title: 'Slow queries, fast callers', detail: 'Graph queries can run for a while, so the API has to accept work and return results without blocking its callers.' },
      { title: 'Five different sources', detail: 'Each source has its own shape and pace, yet the graph has to stay consistent and current.' },
    ],
    delivered: [
      { title: 'JupiterOne API', detail: 'Led a Django REST service with async J1QL query jobs and endpoints for Wiz and Tenable findings.' },
      { title: 'J1QL-to-SQL library', detail: 'Designed and built the translation library that opened graph data to SQL analytics.' },
      { title: 'Five ingestion pipelines', detail: 'Built and maintained the pipelines that keep the security graph continuously up to date.' },
      { title: 'Audit readiness', detail: 'Kept findings, fixes and plugin details flowing into the graph, so it stays ready for audit questions.' },
    ],
    boundary: CASE_STUDY_BOUNDARY,
    stack: ['Django', 'REST API', 'JupiterOne', 'J1QL', 'SQL', 'Wiz', 'Tenable', 'ServiceNow'],
    flow: ['Named sources', 'Ingestion pipelines', 'Security graph', 'API and SQL'],
    stages: [
      { emoji: '🛰️', label: 'Named sources', hint: 'Wiz, ServiceNow/ESP, Symphony/Tenable, fixed findings, plugin metadata', tone: 'indigo' },
      { emoji: '🚚', label: 'Ingestion pipelines', hint: 'Five published pipelines keep the graph current', tone: 'teal' },
      { emoji: '🕸️', label: 'Security graph', hint: 'JupiterOne graph used for findings and audit readiness', tone: 'violet' },
      { emoji: '🧮', label: 'API and SQL', hint: 'Django API plus J1QL-to-SQL for analytics consumers', tone: 'emerald' },
    ],
    flowchart: `flowchart LR
  W["🛰️ Wiz"] --> P["🚚 Ingestion pipelines"]
  N["📋 ServiceNow / ESP"] --> P
  Y["🔎 Symphony / Tenable"] --> P
  F["✅ Fixed findings"] --> P
  M["🏷️ Plugin metadata"] --> P
  P --> G["🕸️ JupiterOne graph"]
  G --> API["🔌 Django REST API"]
  G --> SQL["🧮 J1QL to SQL"]
  API --> C["👥 Analytics consumers"]
  SQL --> C
  class W visitor
  class N visitor
  class Y visitor
  class F visitor
  class M visitor
  class P client
  class G data
  class API app
  class SQL ai
  class C edge`,
    sequence: `sequenceDiagram
  autonumber
  participant Src as Named sources
  participant Pipe as Ingestion pipelines
  participant Graph as JupiterOne graph
  participant API as Django API
  actor A as Analytics consumer
  Src->>Pipe: Findings and metadata
  Pipe->>Graph: Keep the graph current
  A->>API: Request graph data
  API->>Graph: Query, including J1QL to SQL
  Graph-->>API: Graph-origin results
  API-->>A: SQL-friendly answer`,
    architecture: `flowchart LR
  subgraph SRC["🛰️ Sources"]
    direction TB
    W["Wiz"]
    N["ServiceNow / ESP"]
    Y["Symphony / Tenable"]
    F["Fixed findings"]
    M["Plugin metadata"]
  end
  subgraph PIPE["🚚 Pipelines"]
    direction TB
    CON["One connector per source"]
    MAP["Map to graph entities"]
    UP["Upsert only what changed"]
  end
  subgraph GRAPH["🕸️ Graph"]
    G["JupiterOne security graph"]
  end
  subgraph API["🔌 Query service"]
    direction TB
    REST["Django REST API"]
    TR["J1QL to SQL translator"]
    CA["Result cache"]
  end
  C["👥 Analytics consumers"]
  O["📈 Metrics, logs and alerts"]
  W --> CON
  N --> CON
  Y --> CON
  F --> CON
  M --> CON
  CON --> MAP --> UP --> G
  C --> REST --> TR --> G
  REST <--> CA
  CON -.-> O
  REST -.-> O
  class W,N,Y,F,M visitor
  class CON,MAP,UP client
  class G data
  class REST app
  class TR ai
  class CA edge
  class C edge
  class O obs`,
    scale: [
      { title: 'Incremental sync', detail: 'Pipelines detect what changed at each source and upsert only that, rather than reloading everything.' },
      { title: 'Paged, batched source calls', detail: 'Connectors page through source APIs and write in batches, staying within each provider’s limits.' },
      { title: 'Stateless query service', detail: 'API workers hold no state, so more can be added behind the load balancer.' },
      { title: 'Caching repeat queries', detail: 'Common analytics questions are answered from a short-lived cache instead of hitting the graph again.' },
    ],
    availability: [
      { title: 'Independent pipelines', detail: 'Each source has its own pipeline, so one failing source does not hold up the others.' },
      { title: 'Last good state', detail: 'If a sync fails, the graph keeps its last complete data and the run is retried later.' },
      { title: 'Dead-letter handling', detail: 'Records that cannot be mapped are parked with the reason, instead of failing the whole run.' },
      { title: 'Timeouts and health checks', detail: 'Slow upstream calls time out cleanly, and unhealthy API instances are taken out of rotation.' },
    ],
    failure: `sequenceDiagram
  autonumber
  participant Src as Source API
  participant Pipe as Pipeline
  participant Graph as Security graph
  participant Ops as On-call alerts
  actor A as Analytics consumer
  participant API as Query service
  Pipe->>Src: Fetch changes since the last sync
  Src-->>Pipe: Source unavailable
  Pipe->>Ops: Alert and schedule a retry
  Note over Graph: Keeps its last complete data
  A->>API: Ask a question in SQL terms
  API->>Graph: Translated query
  Graph-->>API: Results from the last good sync
  API-->>A: Answer, marked with its freshness`,
    decisions: [
      {
        choice: 'Translate queries instead of exporting the graph',
        why: 'Consumers keep their SQL tools while the graph stays the single source of truth.',
        tradeoff: 'The translator must cover the query shapes consumers need, and grows with them.',
      },
      {
        choice: 'One pipeline per source',
        why: 'Each source fails, scales and changes on its own schedule, so isolation keeps faults contained.',
        tradeoff: 'Shared logic has to live in a common library to avoid drift between pipelines.',
      },
      {
        choice: 'A REST API in front of the graph',
        why: 'Authentication, validation and caching live in one place.',
        tradeoff: 'An extra hop compared with querying the graph directly.',
      },
    ],
    security: [
      { title: 'Authenticated, scoped access', detail: 'Consumers call the API with scoped credentials, and each call is authorized.' },
      { title: 'Validated query translation', detail: 'Queries are parsed and validated before translation, which blocks injection.' },
      { title: 'Least-privilege connectors', detail: 'Each connector uses read-only credentials for its source, held in a secret manager.' },
      { title: 'Audit-ready graph', detail: 'Findings carry their source and timestamps, so the graph supports audit questions.' },
    ],
    impact: [
      'Analytics teams query security-graph data with familiar SQL tooling.',
      'Five live pipelines keep the graph current and audit-ready.',
      'Adding a source means adding a pipeline, not redesigning the system.',
    ],
  },
  {
    id: 'security-document-search',
    title: 'Security document search',
    employer: 'HCL America Inc./HCLTech',
    period: 'Oct 2024 — Aug 2026',
    problem:
      'Security answers were buried in enterprise documents, and keyword search rarely found them.',
    situation:
      'Security knowledge for engineering teams lives in ServiceNow documents that keep changing. People ask questions in their own words, not in the words of the document. The system lets engineers ask in natural language and get answers grounded in that document set.',
    approach:
      'Use retrieval-augmented generation (RAG) so answers come from real documents. Enterprise ServiceNow documents are ingested into a vector store, which finds passages by meaning and not only by keyword. Incremental sync picks up new and changed documents, so the searchable set follows the source.',
    role:
      'Technical Manager/Architect, who designed and delivered the retrieval system from ingestion to search.',
    outcome:
      'Engineering teams can search enterprise security knowledge in natural language, over a document set that stays current as records change.',
    challenges: [
      { title: 'Different words, same question', detail: 'Engineers rarely phrase a question the way a document does, so matching has to work on meaning.' },
      { title: 'Documents keep changing', detail: 'An answer from an outdated document can be worse than none, so freshness is part of correctness.' },
      { title: 'Grounded answers', detail: 'In security work an invented answer is a risk, so every answer has to come from the documents.' },
    ],
    delivered: [
      { title: 'RAG architecture', detail: 'Designed the retrieval system around grounded answers from enterprise documents.' },
      { title: 'Document ingestion', detail: 'Built the path from ServiceNow documents to a searchable vector store.' },
      { title: 'Incremental sync', detail: 'Kept the index in step with the source without reprocessing everything.' },
      { title: 'Natural-language search', detail: 'Delivered plain-language security search to engineering teams.' },
    ],
    boundary: CASE_STUDY_BOUNDARY,
    stack: ['RAG', 'Vector store', 'ServiceNow', 'Python'],
    flow: ['Documents', 'Incremental sync', 'Vector search', 'Natural-language answers'],
    stages: [
      { emoji: '📄', label: 'Documents', hint: 'Operational security documents from ServiceNow', tone: 'indigo' },
      { emoji: '🔄', label: 'Incremental sync', hint: 'The document set stays current as records change', tone: 'teal' },
      { emoji: '🧭', label: 'Vector search', hint: 'Retrieval over the stored document vectors', tone: 'amber' },
      { emoji: '💬', label: 'Natural-language answers', hint: 'Engineers ask in ordinary language', tone: 'emerald' },
    ],
    flowchart: `flowchart LR
  D["📄 ServiceNow documents"] --> S["🔄 Incremental sync"]
  S --> V["🧭 Vector store"]
  E["👷 Engineer question"] --> R["💬 Natural-language search"]
  V --> R
  R --> A["✅ Retrieved answer"]
  class D visitor
  class S client
  class V data
  class E visitor
  class R ai
  class A app`,
    sequence: `sequenceDiagram
  autonumber
  participant Docs as ServiceNow documents
  participant Sync as Incremental sync
  participant Vec as Vector store
  actor E as Engineer
  Docs->>Sync: New or changed documents
  Sync->>Vec: Update the searchable set
  E->>Vec: Ask in natural language
  Vec-->>E: Answer from the documents`,
    architecture: `flowchart LR
  subgraph SRC["📄 Source"]
    D["ServiceNow security documents"]
  end
  subgraph SYNC["🔄 Incremental sync"]
    direction TB
    CH["Detect new and changed records"]
    CK["Split into passages"]
    EM["Create embeddings"]
  end
  subgraph IDX["🧭 Index"]
    direction TB
    V["Vector store"]
    MD["Document metadata and access"]
  end
  subgraph QRY["💬 Query service"]
    direction TB
    QE["Understand the question"]
    RT["Retrieve and filter by access"]
    AN["Answer with cited passages"]
  end
  E["👷 Engineer"]
  O["📈 Metrics, logs and alerts"]
  D --> CH --> CK --> EM --> V
  CH --> MD
  E --> QE --> RT
  V --> RT
  MD --> RT
  RT --> AN --> E
  CH -.-> O
  AN -.-> O
  class D visitor
  class CH,CK,EM client
  class V,MD data
  class QE,RT app
  class AN ai
  class E visitor
  class O obs`,
    scale: [
      { title: 'Re-embed only what changed', detail: 'The sync tracks each document’s last change and embeds only new or edited passages.' },
      { title: 'Batched embedding', detail: 'Passages are embedded in batches, which keeps throughput high and costs predictable.' },
      { title: 'Approximate nearest-neighbor search', detail: 'The vector index finds similar passages quickly without comparing against every one.' },
      { title: 'Stateless query service', detail: 'Query workers scale horizontally, and frequent questions can be served from cache.' },
    ],
    availability: [
      { title: 'Checkpointed sync', detail: 'The sync records how far it got, so an interrupted run resumes instead of starting over.' },
      { title: 'Graceful degradation', detail: 'If the answer model is slow or unavailable, engineers still get the most relevant passages with links.' },
      { title: 'Rebuildable index', detail: 'The source system stays the source of truth, so the index can always be rebuilt from it.' },
      { title: 'Timeouts and fallbacks', detail: 'Model calls have strict timeouts and a fallback path instead of hanging the request.' },
    ],
    failure: `sequenceDiagram
  autonumber
  actor E as Engineer
  participant Q as Query service
  participant V as Vector store
  participant M as Answer model
  E->>Q: Ask in natural language
  Q->>V: Retrieve passages the engineer may see
  V-->>Q: Ranked passages
  Q->>M: Draft an answer from those passages
  alt Model answers in time
    M-->>Q: Answer with citations
    Q-->>E: Answer and sources
  else Model is slow or unavailable
    Q-->>E: Most relevant passages with links
  end`,
    decisions: [
      {
        choice: 'Incremental sync over nightly rebuilds',
        why: 'Security documents change often, and engineers need the current version.',
        tradeoff: 'The sync must handle edits and deletions correctly, not just additions.',
      },
      {
        choice: 'Answers must cite their passages',
        why: 'Engineers can check the source, which builds trust and exposes gaps.',
        tradeoff: 'Answers are limited to what the documents actually say.',
      },
      {
        choice: 'Split by document structure',
        why: 'Passages follow headings and sections, so each one carries complete context.',
        tradeoff: 'Splitting has to be tuned to the kinds of documents in the set.',
      },
    ],
    security: [
      { title: 'Access-aware retrieval', detail: 'Results are filtered by who is asking, so search never reveals a document the engineer cannot open.' },
      { title: 'Documents treated as data', detail: 'Retrieved text is never followed as instructions, which guards against prompt injection.' },
      { title: 'No secrets in prompts', detail: 'Credentials stay in a secret manager and never reach the model.' },
      { title: 'Audited questions', detail: 'Questions and the sources used to answer them are logged for review.' },
    ],
    impact: [
      'Engineers find answers in operational security documents in plain language.',
      'Every answer can be traced to its source passages.',
      'The searchable set stays current as records change.',
    ],
  },
];

export const CASE_STUDY_IDS = CASE_STUDIES.map((study) => study.id);

export function isCaseStudyId(value: unknown): value is string {
  return typeof value === 'string' && CASE_STUDY_IDS.includes(value);
}

/** Known ids in catalog order. A missing list means every study; an empty list means none. */
export function sanitizeCaseStudyIds(value: unknown): string[] {
  if (!Array.isArray(value)) return [...CASE_STUDY_IDS];
  const wanted = new Set(value.filter(isCaseStudyId));
  return CASE_STUDY_IDS.filter((id) => wanted.has(id));
}

export function visibleCaseStudies(settings: {
  enableCaseStudies: boolean;
  caseStudiesEnabled: readonly string[];
}): CaseStudy[] {
  if (!settings.enableCaseStudies) return [];
  const enabled = new Set(settings.caseStudiesEnabled);
  return CASE_STUDIES.filter((study) => enabled.has(study.id));
}
