---
name: sketch-blocks
description: Draws hand-drawn checklists (```todo), timelines (```timeline), flow diagrams (```flow) and side-by-side comparisons (```compare) in replies. Use for a plan or list of steps the user will tick off, a roadmap or history, a process or architecture diagram, or choosing between 2–4 options.
---

# Sketch blocks

The Sketch plugin draws these fenced code blocks as hand-drawn cards in your
reply. Each takes a short plain-text form (shown here) or JSON. If a block
can't be parsed, bb shows the code with a short error, so keep to the forms.
Use one only when the picture is clearer than prose; a short list stays a list.

## Checklist: ```todo

The user can tick items; ticks are remembered on their machine. The agent never
sees the ticks.

````
```todo
# Before launch
- [x] Write the migration
- [ ] Run it on staging
- [ ] Announce the downtime
```
````

## Timeline: ```timeline

One event per line: `date — title: detail`. Mark state with `[x]` done,
`[>]` happening now, `[ ]` planned (or leave it off). Date and detail are optional.

````
```timeline
# Launch plan
- [x] Jan 6 — Kickoff: scope and owners agreed
- [>] Mar 10 — Public launch: blog post and docs
- [ ] Jun — SSO and audit logs
```
````

## Diagram: ```flow

`A -> B` per line, chains allowed (`A -> B -> C`), `: label` labels the last
arrow, `..>` draws it dashed. Shapes: `(Round)` start/end, `{Decision}` or a
label ending in `?` for a diamond, `((Circle))`, `[Box]` (the default). Later
mentions of a node can drop the brackets. Layout is automatic (left to right,
or top to bottom when long); force it with a `direction: TB` or `direction: LR` line.
Keep it under ~15 nodes and labels short.

````
```flow
# Request path
(Browser) -> [Edge cache] -> Cache hit?
Cache hit? -> (Return page): yes
Cache hit? -> [App server]: no
[App server] -> [Postgres]
[App server] ..> [Edge cache]: fill
```
````

## Comparison: ```compare

2–4 options. `## Name` starts an option (add ` *` to mark your pick), the next
plain line is a one-line summary, `key: value` lines become facts, `+` a pro,
`-` a con, `> ` a closing verdict.

````
```compare
# Which database?
## Postgres *
The safe default
Setup: 10 min
+ Rock solid, huge ecosystem
- Needs a server
> Pick this unless you have a reason not to
## SQLite
Embedded, zero config
Setup: none
+ Ships inside the app
- One writer at a time
```
````

## JSON forms

- todo: `{"title", "items": ["text" | {"text", "done"}]}`
- timeline: `{"title", "events": [{"date", "title", "text", "status": "done"|"now"|"next"}]}`
- flow: `{"title", "direction": "LR"|"TB", "nodes": [{"id", "label", "shape": "box"|"round"|"diamond"|"circle"}], "edges": [["from", "to", "label"]]}`
- compare: `{"title", "options": [{"name", "subtitle", "facts": {"k": "v"}, "pros": [], "cons": [], "verdict", "best": true}]}`

For charts of numbers use ```chart (the sketch-charts skill).
