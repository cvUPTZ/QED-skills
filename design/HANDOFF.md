# QED handoff, unified set
project/: all screens and identity boards, one folder. canvas.json: identity, student, teacher rows. Read DESIGN.md first.
identity-and-landing/Main.dc.html is now Mark.dc.html.

## Unified in this pass
Removed at the user's request: Landing and Square (story landing page, diagnostic square). Older notes below that mention them no longer apply.
Logo, teacher tabs (and wrong "current" markers), level colours on Main, Learn, Reader, Book; focus ring. Not render-checked.

## Still different
- Sidebar (studio menu) and TeacherReview (own sub-tabs) are not merged with the teacher header.
- Board heights are 768 and 648. Identity boards were not restyled.
- Book is 4AM but its diagnostic button opens Main, which is 2AS.

---
Previous notes:
# QED handoff, 26 Dec 2026
screens/: app screens. identity-and-landing/: visual identity, story landing page, diagnostic square. All .dc.html need the Design canvas runtime.
Canvas: https://claude.ai/artifact/6aG2UmiLfmTTLnXCuZgooy (private to the user).

## Changed this session
- Fixed: Learn counter, Arabic plurals, decimal commas, model answer P, geometry figure to scale, graph axis numbers, Quality summary and secondary row (derived from totals), sidebar.
- Map and Atlas: one square per skill (314). Domain filter and prerequisite links removed (no real data).
- Identity: the square mark is also the unit of progress. Level colours: 1AS #47609F, 2AS #4A7337, 3AS sage #C6C8B5, 4AM #34786F.
- Landing: illustrated cracked tower story (2AS derivative, back to 4AM x² − 4).
- Square: (x+3)² diagnostic with area model and suggested path.

## Open
- Real skill list needed (prerequisite 5AP-002, Path skill names).
- Covers missing for 1AP–5AP and 1AM–3AM. App book screens still use old 4AM colour.
- Lawyer: Join sends the name before guardian consent.
- Teacher check: tower chain and mistake-to-step links.
- Navigation and logo differ across screens. Landing not checked on phone. Footer non-affiliation statement unconfirmed.
- Reader: chapter list incomplete.

---
Earlier notes (some items now fixed):

# QED UI redesign: handoff (25 Dec 2026)
QED: Arabic (RTL) adaptive maths platform for Algerian students (qed-skills.vercel.app). The user writes in English; the UI is Arabic.
Live canvas of the newer screens: https://claude.ai/artifact/H1UA9FWPfAS4ZbXJRQXXGq (private to the user).

## Files (project/)
One .dc.html per screen. canvas.json is the layout. They need the canvas runtime (support.js, not included).

Earlier screens, unchanged (1366x768):
- Student: Main (quiz start), Question, Result, Retest, Path, Learn, Book.
- Teacher: Map, Quality, Review, Library, Exercise, Decompose, Access, Class.

New in this session:
| File | Screen | Canvas name |
|---|---|---|
| Join | Student joins a class (code, name, pending approval) | Main |
| Requests | Teacher: class code, accept/reject join requests | Requests |
| Sidebar | Studio right-hand menu, grouped, collapsible | Sidebar |
| SkillPanel | Skill detail panel: tabs, hints, 2 exercises, path diagram, board mode | SkillPanel |
| TeacherReview | Exercise review: queue, exercise, report side by side | TeacherReview |
| Atlas | National skill map as a light "constellation", year slider | Map |
| Reader | Textbook reader, one side menu | Reader |
| Workspace | Answer workspace: column addition, fraction, length, graph, variation table | Workspace |

New boards are 1366x648 (the user's visible browser height), except Join and Requests (768).

## Style
Paper #FAF9F6, border #DDD9D0, selected #EBE5DC, teal #1F6F80, green #228055, yellow #E8E27A, red #C8372D.
IBM Plex Sans Arabic; Amiri for book titles.

## User preferences seen
- No dark mode for the designs (said of the atlas).
- Found the first, plain map redesign too weak; asked for a "beautiful diagram visual" for the learning path.
- Wants the answer workspace simple, adapted to level and maths domain, not only multiple choice.
- Sends screenshots of the live app, often with no text; so far treated as "redesign this".

## State
Mockups with sample data, not connected to the app. Atlas stars and links are generated, not the real 314 skills.
Reader page is a written sample. Exercise texts, hints and feedback need a maths teacher's check. Phone versions parked.
Join and Requests do not share data. Guardian form is not written.
Join/consent: Algerian Law 18-07 (amended by 25-11, July 2025) requires consent from a child's legal representative,
or a judge's authorisation. Whether a paper form via the teacher is enough is unconfirmed; a lawyer should check.

## Problems seen in the live app
- Diagnostic Thales question asks for IJ; I and J are not defined or drawn.
- Result page: 1 mastered lesson of 5 questions, yet says all lessons were answered.
- Diagnostic relies on students grading themselves.
- Draft DZ-1AP-T2-M01-E05-S1 states the answers in the question; auto-check says sound.
- Draft DZ-2AP-T1-M01-E05-S1 uses numbers over 30 for an "under 30" skill.
- Skill 2AS-GE-002: practice question shows its answer; dot-grid visual is unrelated; k/1 shown for 1/k; slider 0% at max end.
- 2AS book header says "علوم وتكنولوجيا" (the 1AS stream name).

## Open items from the earlier handoff (not re-checked)
- Retest result does not update Path; no student identity; rejected exercises have no follow-up route.
- Gates show failures while the footer reads all clear.
- Exercise answer seemed to miss P = 7/10. Questions share ID 2AS-001.
- Prerequisite 5AP-002 for decimal comparison looks wrong; skill codes render garbled (use <bdi>).
- All path cards show 88% mastery. A stopped teacher code showed a same-day login.

## Possible next steps (not requested yet)
Guardian consent form; server-side consent check and code-guess limits; how a student signs in on another device;
answer type and expected answer stored per exercise; teacher marking for proofs; phone layouts when the user asks.
