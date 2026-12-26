# Finish the redesign

Follow AGENTS.md, design/DESIGN.md and design/HANDOFF.md. PNGs are in design/png/.

## Rules
- Change layout and style only. Keep data, logic, routes, permissions and authentication.
- Match position, order, spacing and size of each block, not only colours.
- If the app has a feature the design lacks, keep it and list it.
- Never copy sample data. Never show file paths or terminal commands.
- Keep Arabic RTL and light theme. Designs are desktop (1366); stack columns on phones.
- Do not build Join, Requests or Class.

## First
Run lint and build on the current code and fix errors in
TextbookAccessManager.tsx, QAReviewView.tsx and WorkflowTrackerView.tsx (new layouts, not yet run).

## Then, one screen per commit
For each: change, run lint and build, screenshot at 1366x648, compare with the PNG, fix differences.

| Order | Design PNG | App file |
|---|---|---|
| 1 | Library, Decompose, Exercise | DecortiqueurView.tsx, ExerciseDecompositionView.tsx |
| 2 | TeacherReview | TeacherPortalView.tsx |
| 3 | Main, Question, Result, Retest | StudentDiagnosticPortal.tsx |
| 4 | Reader, Book, Learn | Textbook*Viewer.tsx, *ProbesPanel.tsx |
| 5 | Map, SkillPanel, Path | SkillUniverseView.tsx, LearningPathView.tsx |

Workspace and Sidebar have designs too: find the matching code, and ask before removing any link.
Atlas is the same as Map: build it once.

## Last
Report: screens done, screens skipped and why, and whether the data has 284 or 314 skills
(index.html says 284).

## Old look
The owner wants none of the old look. design/ is the only visual reference.
Where an old block and the design differ, follow the design. Keep every function;
if the design has no place for one, put it in a plain menu or "more" link in the design's style.
