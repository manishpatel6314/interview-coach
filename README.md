# Interview Coach

A Mac app for practising senior engineering interviews out loud. The interviewer asks by voice, you answer by voice, and you see what to fix.

![The Today page: the next interview, today's plan and new jobs](docs/today.png)

| Feedback on a spoken answer | The day-by-day plan |
| --- | --- |
| ![Scores, what to fix first and a stronger answer](docs/feedback.png) | ![Steps to tick for today, with the other days beside them](docs/plan.png) |
| **A CV tailored to one job** | **Jobs that fit** |
| ![What the CV proves, what it does not show, and every change](docs/cv.png) | ![A list of jobs with matching skills](docs/jobs.png) |

The screenshots use sample data. The people and companies in them are made up.

- **Plan**: a day-by-day preparation plan with steps to tick, questions to answer aloud and job links. It is read from `~/.interview-coach/data/plan.json`; your ticks are saved separately. An unfinished day waits for you, and the days after it move back. For a coding step, choose your file or project folder and the coach scores it and says what to fix first.
- **Practice**: hold the space bar and speak. Your words appear while you talk. Mock interviews give feedback only at the end, like a real one. Past questions lists the system design questions you answered, so you can answer them again. Show me how to think prepares you for a question before you answer: what the interviewer wants, what to clarify, the order to think in, how to open each part, and what a 2 and a 4 sound like for each mark. After a scored answer it starts from what you said. It is not offered during a mock interview. Retry with a coach takes a question you answered before: every try is scored by the same rules, and then the coach names the one mark to work on, asks questions that lead you to the missing part, and gives an order for the next try. It never writes the answer, and coached tries do not count in your progress.
- **Scores**: your answer (facts, depth, reasoning, structure, English) and your fluency (pace, filler words, long pauses).
- **Models**: eight short lessons with small open models from Hugging Face, in learning order: search by meaning, reranking, text generation, tool calls, checking answers against a source, hiding names, speech to text and LoRA training. Each has Python code to copy, what each part does, what to try, a common trap and three interview questions. The app does not run the code; you run it with uv or in a notebook.
- **Coding**: small build tasks in a real terminal, with or without AI tools, then you explain your decisions. It can set up a solution file and a test file in Kotlin, Dart or Python. Ask the interviewer clears up what the task means without giving the solution. Pause stops the clock until you choose Resume. Closing the app pauses the round too, and the same task and code are there when you open it again. Give up shows a full answer with tests that were really run, saves both in an actual-solution folder beside your code, and the task comes back as a new one after 3 to 5 days. Past tasks lists every one you tried, so you can try it again from an empty folder. For a coding task or a system design question, Learn the concepts explains the ideas behind it before you try again.
- **CV**: edit your CV on the page, download it as a PDF, share it from the Mac share menu, and be interviewed on what it claims. Every save keeps the older versions. Paste a company profile and a job description to get a copy tailored to that job; it only rewords, reorders and leaves out what your CV already says, shows every change, and lists what you are missing.
- **Jobs**: open roles from public company job boards and the Himalayas remote job site, by type and by city or remote. Refresh looks for new ones. Practising for a job also looks for questions candidates posted online about that company, and shows only those whose words are found on the linked page. The app never applies for you.
- **Interviews**: see invites from Google Calendar (read only), or add one from a calendar file, a pasted email or by hand, then practise for that company.
- **Feed**: engineering articles that turn into spoken interview questions. Paste any link to be asked about it.

## Set up

You need a Mac, Node 22, [Homebrew](https://brew.sh) and [Claude Code](https://code.claude.com) signed in to your account.

```sh
brew install whisper-cpp
npm install
npm run setup     # downloads the speech model, about 550 MB
npm start
```

`npm test` runs the tests and `npm run package` builds the app into `dist/`.

## What stays on your Mac

Your voice never leaves it: speech is turned into text by a local Whisper model. The text of your answers, your profile, your CV and its notes, your code from a task or a plan step you ask it to check, job descriptions and pasted emails are sent to Claude for scoring. Everything is saved in `~/.interview-coach`, outside this folder.

"Without AI" blocks the common AI commands in the terminal. It is a reminder to be honest with yourself, not a lock.

## How it is built

| Part | Choice | Why |
| --- | --- | --- |
| App | Electron, no UI framework | One real terminal, microphone access and a small code base |
| Speech to text | whisper.cpp server on localhost | Private, and fast enough to update the text while you talk |
| Interviewer voice | macOS `say` | Free and works offline |
| Judge | Claude Code with a JSON schema | Uses your existing login; the result always has the same shape |
| Storage | JSON files | One user and small data, easy to read and back up |

Live text works by transcribing the current phrase again every half second or so, then keeping it once the phrase is about 14 seconds long and there is a quiet moment to cut at.
