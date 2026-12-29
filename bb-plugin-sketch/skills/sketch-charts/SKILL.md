---
name: sketch-charts
description: Draws hand-drawn charts of numbers in replies with a ```chart code block (bar, horizontal bar, line, area, pie, donut, scatter). Use when the user asks for a chart, graph, plot or visualization, or when numbers in a reply compare better as a picture than as a list.
---

# Sketch charts

The Sketch plugin turns a fenced code block whose language is `chart` into a
hand-drawn chart inside your reply. Write the data as JSON; bb draws it. A
"Show data" link under the chart reveals the numbers as a table.

Markdown tables in replies are already restyled with a pen-and-paper look, so
for exact values a normal Markdown table is still the right choice.

## Format

````
```chart
{
  "type": "bar",
  "title": "Weekly active users",
  "subtitle": "Last 6 weeks",
  "labels": ["W1", "W2", "W3", "W4", "W5", "W6"],
  "series": [{ "name": "Users", "data": [1200, 1580, 1490, 2010, 2380, 2790] }]
}
```
````

- `type`: `bar`, `hbar` (horizontal bars, best for long labels or rankings),
  `line`, `area`, `pie`, `donut`, `scatter`. Default `bar`.
- `labels` + `series`: one entry per category; each series has `name` and
  `data` (numbers aligned with `labels`). Several series draw side by side
  with a legend; add `"stacked": true` to stack bars.
- Shortcuts for one series: `"values": [...]` with `labels`, or
  `"data": { "Apples": 3, "Pears": 5 }`, or
  `"data": [{ "label": "Mon", "value": 3 }]`.
- Scatter: each series' `data` is `[[x, y], ...]` pairs.
- Optional: `title`, `subtitle`, `xLabel`, `yLabel`, `prefix` (e.g. `"$"`),
  `unit` (e.g. `"%"`, `" ms"`, `"k"`), `colors` (array of CSS colors).

## Choosing a chart

- Comparing a handful of categories: `bar`; long names or more than ~8: `hbar`.
- Change over time: `line` (several series) or `area` (one series).
- Parts of a whole (up to ~8 parts): `donut` or `pie`. With `"unit": "%"` the
  donut's center names the biggest slice.
- Relationship between two measures: `scatter`.

Keep it focused: one idea per chart, a short title that says what to notice,
and round numbers when precision doesn't matter. Write a sentence of takeaway
next to the chart rather than restating every value.

The JSON must be valid (comments and trailing commas are tolerated). If it
can't be drawn, bb shows the code block with a short reason underneath.
