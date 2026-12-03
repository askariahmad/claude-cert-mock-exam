# Claude Certification Mock Exam (`CCAR-F` & `CCDV-F`)

A practice and exam-simulation app for candidates preparing for **Anthropic's Claude Certified Architect – Foundations (`CCAR-F`)** and **Claude Certified Developer – Foundations (`CCDV-F`)** certifications.

It simulates the timing, question formats, domain weights, and **100–1,000 scaled scoring** of the real Pearson VUE exams using **893** practice questions across **17** exam sets.

---

## Which Certification Track Should I Choose?

| Track | Who It Is For | Exam Length | Time Limit | Passing Score | Question Types |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Architect (`CCAR-F`)** | Solutions architects & engineers designing multi-agent systems, tool contracts, and Claude Code workflows | 60 questions | 120 minutes | **720 / 1,000** | Single-choice across 5 domains (`D1`–`D5`) and 4 of 6 real-world scenarios |
| **Developer (`CCDV-F`)** | Application developers building with the Claude API, SDKs, MCP servers, caching, and evals | 53 questions | 120 minutes | **720 / 1,000** | Single-choice + **Select-TWO** multi-response across 8 domains (`D1`–`D8`) |

---

## How Scoring Works (Just Like the Real Exam)

- **100–1,000 Scaled Score**: Your raw performance is converted to the official `100–1,000` scale with **720** as the passing cut score.
- **Total Score Determines Pass/Fail**: A single weak domain does not automatically fail you if your overall scaled score reaches **720 or higher**.
- **All-or-Nothing Select-TWO**: On `CCDV-F` questions that ask you to select two answers, you must get **both** right to earn credit (no partial credit).
- **No Penalty for Guessing**: Unanswered questions score 0, so never leave a question blank before submitting.
- **No Memorized Answer-Letter Bias**: Answer choices (`A`–`E`) are shuffled on each attempt, and explanations automatically update their letter references to match what is on your screen.

---

## How to Use the App

### 1. Pick a Mode in the Exam Hub
- **Blueprint-Weighted Mock**: Simulates a full official exam (`60` or `53` questions) balanced across all domain weights. For `CCAR-F`, you can pick which 4 of the 6 official scenarios to include.
- **Domain-Targeted Drill**: Focus on specific domains where your score is below 72%.
- **Select-TWO / Missed Questions Review**: Re-practice every question you missed in earlier attempts until you master them.
- **Published Practice Forms**: Take any of the **17** included practice tests individually.

### 2. Choose Proctored Mode or Study Mode
- **Proctored Mode**: Simulates real exam conditions with a 120-minute countdown timer, question flagging, and a final review screen before grading.
- **Study Mode**: Lets you click **Check Answer** on any question to immediately see the correct answer, why each distractor is wrong, and the architectural reasoning.

### 3. Keyboard Shortcuts During an Exam
- **`1`–`5`**: Select or toggle options `A`–`E`
- **`F`**: Flag or unflag the current question for review
- **`Left` / `Right` Arrow**: Move to the previous or next question

### 4. Track Weak Domains with the Skill Radar Chart
- The **Readiness Snapshot** on the home screen shows your latest scaled score and a color-coded **Domain Skill Radar Chart** highlighting your weakest domain (**Focus area**).
- Click the radar chart (or **Analytics**) to view your larger cumulative domain breakdown:
  - **Green (`>= 80%`)**: Strong
  - **Amber (`72–79%`)**: Near Cut
  - **Red (`< 72%`)**: Needs Review
- Use **Export JSON** and **Import JSON** on the Analytics page to back up or move your study history between browsers.

---

## Question Bank Breakdown (**893** Total Questions)

### `CCAR-F` — Claude Certified Architect – Foundations (**466** questions)

| Domain | Topic | Questions |
| :--- | :--- | ---: |
| `D1` | Agentic Architecture & Orchestration | 208 |
| `D2` | Tool Design & MCP Integration | 81 |
| `D3` | Claude Code Configuration & Workflows | 65 |
| `D4` | Prompt Engineering & Structured Output | 63 |
| `D5` | Context Management & Reliability | 49 |

### `CCDV-F` — Claude Certified Developer – Foundations (**427** questions)

| Domain | Topic | Questions |
| :--- | :--- | ---: |
| `D1` | Agents and Workflows | 95 |
| `D2` | Applications and Integration | 119 |
| `D3` | Claude Code | 22 |
| `D4` | Eval, Testing, and Debugging | 17 |
| `D5` | Model Selection and Optimization | 62 |
| `D6` | Prompt and Context Engineering | 38 |
| `D7` | Security and Safety | 37 |
| `D8` | Tools and MCPs | 37 |

---

## Official Exam-Day & Retake Policies (Reference)

- **Validity**: Credentials are valid for **12 months** (with free, non-proctored renewal assessments).
- **Retake Cooldowns**: If you do not pass, waiting periods are **14 days** after the 1st attempt, **30 days** after the 2nd, and **90 days** after the 3rd (maximum **4 attempts** per rolling 12-month period).

---

## Running Locally

Requires **Node.js 20+**:

```powershell
npm.cmd install
npm.cmd run dev
```

Then open the local URL shown in your terminal (typically `http://localhost:5173/`).
