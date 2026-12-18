# 45: Project skill: where code lives

- Built: `.agents/skills/writing-code/SKILL.md`, Chaya's code placement skill adapted from her Python version to this repo: who owns which decision, `src/sim/index.ts` as the only way into the rules, thin views and screens, one list per concept, wording and numbers in one place, and a placement map at the top of every PR description.
- Worked example: the Muscle drag, which #37 made legal while the heist screen's own action list left it unclickable, because actions were listed in three places.
- Proved: the rules were checked against main at 378557a (the three action lists, `src/crew` importing `tuning.ts`, colours in two files). No code changed, so no tests were affected.
- Not finished: the refactor that applies the rules, the import-boundary check and the registry coverage test are separate issues.
