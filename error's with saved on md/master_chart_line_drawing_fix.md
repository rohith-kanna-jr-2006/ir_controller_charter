# Master Chart Line Drawing Fix

## Reference Screenshot

![Reference Screenshot](D:\Images from D\Screenshots\Screenshot 2026-08-11 112654.png)

## Chart Configuration

- **Y-axis stations:** CBE, SA
- **X-axis time:** 00:00
- **Train:** 11014
- **Required path:** CBE → SA at 00:00

## Problem

The chart is drawing an **unwanted straight line** from:

- **CBE at 00:00** → **SA at 00:00**

This line must **not** be drawn.

## Required Behavior

The chart should draw the train path only when there are valid, distinct timetable points.

For the specific case shown:

```text
Y-axis:
CBE
SA

X-axis:
00:00
```

Do **not** connect CBE(00:00) directly to SA(00:00).

### Rule

If two consecutive points have the **same X-axis time (00:00)** but represent different Y-axis stations, do not create a connecting line between them.

In other words:

```text
CBE 00:00
SA  00:00
```

must **not** produce:

```text
SA
 |\
 | \
 |  \
 |   \
CBE
```

The unwanted vertical/diagonal connection should be omitted.

## Implementation Requirement

Before drawing a segment between two consecutive train points, validate the time values.

Conceptually:

```js
if (previousTime !== currentTime) {
    drawLine(previousPoint, currentPoint);
}
```

For the problematic case:

```js
previousPoint = { station: "CBE", time: "00:00" };
currentPoint  = { station: "SA",  time: "00:00" };
```

the segment must be skipped because:

```js
previousPoint.time === currentPoint.time
```

## Important

Do **not** remove valid train-path segments in other cases.

For example, this should remain connected:

```text
CBE 00:00
ED  03:00
SA  06:00
```

because the X-axis times are different.

Expected:

```text
SA   ● 06:00
     |
     ● ED 03:00
    /
   /
CBE ● 00:00
```

The fix should specifically prevent **same-time consecutive points from being connected**.

## Acceptance Criteria

- [ ] CBE at 00:00 is displayed.
- [ ] SA at 00:00 is displayed.
- [ ] No line is drawn between CBE 00:00 and SA 00:00.
- [ ] Valid segments with different times continue to be drawn.
- [ ] No unrelated train paths are affected.
- [ ] The chart should not create artificial straight/diagonal segments when two consecutive timetable records have identical timestamps.
