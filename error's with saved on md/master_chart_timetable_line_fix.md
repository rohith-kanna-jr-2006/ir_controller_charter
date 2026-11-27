# Master Chart — Draw Train Path From Imported Timetable

## Reference Screenshot

![Reference Screenshot](D:\Images from D\Screenshots\Screenshot 2026-08-11 120443.png)

## Important Correction

**Do NOT remove the train line just because two points have the same time.**

The previous behavior was incorrect.

I imported the **actual train timetable/timeline**, and the Master Chart must draw the train path **strictly according to the imported timetable data**.

The chart is a **time-distance graph**:

- **X-axis:** Time
- **Y-axis:** Railway stations
- Each imported timetable record represents a train's position at a specific station and time.
- The red train path must connect the timetable points in their actual chronological/station order.

## Current Problem

The screenshot shows that the timetable data has been imported and the train `11014` points are present, but the connecting line is missing.

There are visible points such as:

- `SA`
- `ED`
- `TUP`
- `CBE`

The system currently displays the points but does not correctly draw the complete path between them.

The required behavior is:

> **Read the imported timetable and draw the train path from those timetable records.**

Do NOT use a hard-coded path.

Do NOT remove segments simply because their timestamps are equal.

---

# Required Drawing Logic

## 1. Use Imported Timetable Data

The source of truth must be the imported timetable.

For example, if the imported timetable contains:

```text
Train: 11014

CBE → 00:00
TUP → 03:00
ED  → 04:00
SA  → 06:00
```

the Master Chart must plot exactly those points and connect them in sequence:

```text
SA  ●
    │
ED  ●
   /
  /
TUP ●
    \
     \
CBE ●
```

The actual geometry must be calculated from the station's Y-axis position and the timetable's X-axis time.

---

# 2. Do Not Invent Times

The application must NOT generate or estimate times.

Do not do this:

```js
CBE 00:00
SA  00:00   // invented
```

if the imported timetable does not contain that value.

Instead:

```js
const timetable = importedTimetable;
```

and use the actual arrival/departure/pass time from the imported record.

---

# 3. Draw Every Valid Timetable Segment

For consecutive timetable records:

```text
Point A = previous timetable record
Point B = next timetable record
```

draw:

```text
Point A → Point B
```

when both records contain valid station/time coordinates.

Conceptually:

```js
for (let i = 0; i < points.length - 1; i++) {
    const current = points[i];
    const next = points[i + 1];

    if (
        current.station &&
        current.time &&
        next.station &&
        next.time
    ) {
        drawLine(
            getX(current.time),
            getY(current.station),
            getX(next.time),
            getY(next.station)
        );
    }
}
```

---

# 4. Sort According to the Timetable

Do NOT sort only by station name.

The train path must follow the **actual timetable sequence**.

If the imported data is already ordered:

```text
CBE
TUP
ED
SA
```

preserve that sequence.

If the imported data contains a sequence/index field, use that field.

If there is an explicit train route/station sequence, use the route sequence rather than alphabetical sorting.

---

# 5. Arrival and Departure Times

If the timetable contains both arrival and departure times, use the appropriate event according to the existing chart design.

Example:

```text
CBE
Arrival: -
Departure: 00:00

TUP
Arrival: 02:55
Departure: 03:00

ED
Arrival: 04:00
Departure: 04:05

SA
Arrival: 06:00
Departure: 06:05
```

The chart should represent the actual movement between these timetable events.

For a station stop, it is acceptable to represent:

```text
Arrival → Departure
```

as a horizontal segment if the chart design requires showing the dwell time.

Example:

```text
Station Y
        ●────────●
       arrival  departure
```

Do not delete this segment merely because the station coordinate is the same.

---

# 6. Same-Time Points

This is critical.

**Do NOT apply this incorrect rule:**

```js
if (previousTime !== currentTime) {
    drawLine();
}
```

That rule must be removed.

Equal timestamps do NOT automatically mean that a line is invalid.

Instead, determine whether the two records represent:

- an actual timetable event,
- a station stop,
- a route transition,
- or duplicated/invalid imported data.

The imported timetable remains the source of truth.

If two consecutive records genuinely have the same timestamp, handle them according to their actual timetable meaning.

---

# 7. Prevent Only Duplicate/Invalid Records

The application may remove a segment only when the imported data itself is invalid or duplicated.

For example:

```text
CBE 00:00
CBE 00:00
CBE 00:00
```

If these are exact duplicate records, they should not produce unnecessary visual lines or points.

But:

```text
CBE 00:00
ED  00:00
SA  01:30
```

must NOT be discarded merely because CBE and ED have the same timestamp.

The rendering logic must respect the timetable.

---

# 8. X-Axis Mapping

The X coordinate must come directly from the timetable time.

For example:

```js
x = timeToX(time);
```

The mapping should correctly handle:

```text
00:00
01:00
02:00
03:00
...
23:00
00:00 (next day, if supported)
```

Do not use a fixed X coordinate for a train or station.

Each timetable event needs its own X coordinate.

---

# 9. Y-Axis Mapping

The Y coordinate must come from the station's actual position in the board configuration.

For example:

```js
y = stationToY(stationCode);
```

For this board:

```text
JTJ
TPT
MOLK
KEY
...
SA
NEA
VRPD
DC
...
ED
...
TUP
...
CBE
```

The train path must move vertically according to the station positions on the Y-axis.

Do NOT calculate Y from arbitrary numeric station IDs.

---

# 10. Expected Result

For an imported timetable like:

```text
Train 11014

CBE  → 00:00
TUP  → 03:00
ED   → 04:00
SA   → 06:00
```

the chart should display:

```text
Time →
00:00     03:00     04:00     06:00

SA                                  ●
                                   /
                                  /
ED                         ●─────
                         /
                        /
TUP              ●─────
                /
               /
CBE      ●────
```

The exact line angle depends on the chart's station and time coordinates.

---

# 11. Main Requirement

### The Master Chart must behave like a railway time-distance chart.

The rendering pipeline should be:

```text
Imported PDF / JSON
        ↓
Timetable Parser
        ↓
Train Timetable Records
        ↓
Validate Records
        ↓
Map Station → Y coordinate
        ↓
Map Time → X coordinate
        ↓
Preserve Timetable Sequence
        ↓
Create Points
        ↓
Connect Consecutive Valid Points
        ↓
Render Train Path
```

The imported timetable is the **single source of truth**.

---

# 12. Acceptance Criteria

- [ ] Imported timetable is used as the source of train-path data.
- [ ] Train `11014` points from the imported timetable are plotted.
- [ ] The red line is drawn through the imported timetable points.
- [ ] The line follows the actual station sequence.
- [ ] The line follows the actual timetable times.
- [ ] X coordinates come from timetable times.
- [ ] Y coordinates come from station positions.
- [ ] No hard-coded train path is used.
- [ ] No artificial timestamps are generated.
- [ ] Do NOT remove lines simply because two timestamps are equal.
- [ ] Exact duplicate records may be filtered.
- [ ] Valid station stops and timetable transitions must remain visible.
- [ ] Arrival/departure dwell segments should be represented when present.
- [ ] Other trains must use the same timetable-driven rendering logic.
- [ ] The implementation must work for different imported timetables without modifying the frontend code manually.

## Final Instruction

**Fix the chart renderer so that it draws the line from the imported timetable. Do not simply remove the line. The timetable data determines where the line must be drawn.**
