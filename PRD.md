# Daytick - System Design

## Overview

Daytick Habit Tracker is a lightweight, self-hosted personal habit and wellness tracking application built with Cloudflare Worker, Cloudflare Worker KV, and a minimal HTML/CSS/JavaScript frontend.

The application is designed around a metadata-driven architecture where every habit is represented as a configurable tracker rather than being hardcoded into the application.

Instead of having dedicated code for Weight, Water Intake, Reading, or Meditation, the application dynamically renders the UI and stores data based on tracker definitions.

The primary design goal is simplicity:

* One document per day
* One definition per tracker
* Minimal API surface
* Extensible without database migrations

---

## Tech Stack
- Runtime: Cloudflare Worker
- Framework: Hono
- Database: Cloudflare Worker KV
- Frontend: VueJS, HTML, JS, CSS, Tailwind

# Architecture

```
Browser
    │
    │ HTTP/JSON
    ▼
Cloudflare Worker Web Server
    │
    │
    ▼
Cloudflare Worker KV
```

---

# Core Concepts

## Tracker Definition

A tracker describes **what** can be tracked.

Example:

```json
{
  "version": 1,
  "id": "mood",
  "name": "Mood",
  "description": "How do you feel today?",
  "icon": "smile",
  "category": "Wellness",
  "displayOrder": 2,
  "type": "enum",
  "allowMultipleEntries": false,
  "maxEntriesPerDay": 1,
  "required": false,
  "analytics": {
    "aggregation": "latest",
    "showInDashboard": true
  },
  "config": {
    "allowMultipleSelection": true,
    "options": [
      {
        "id": "happy",
        "label": "Happy",
        "emoji": "😊",
        "color": "#FFD54F"
      },
      {
        "id": "neutral",
        "label": "Neutral",
        "emoji": "😐",
        "color": "#90A4AE"
      },
      {
        "id": "sad",
        "label": "Sad",
        "emoji": "😔",
        "color": "#64B5F6"
      }
    ]
  }
}
```

Supported tracker types:

| User-Friendly Name | Internal Type   | Examples                                              |
| ------------------ | --------------- | ----------------------------------------------------- |
| ✅ Yes / No         | `boolean`       | Meditation, No Sugar, Gym, Took Medicine              |
| 🔢 Counter         | `counter`       | Water Glasses, Coffee Cups, Cigarettes, Push-ups      |
| 🔢 Number          | `number`        | Weight, Blood Pressure, Calories, Body Fat %          |
| 🕒 Time            | `time`          | Bedtime, Wake-up Time, Lunch Time                     |
| 📅 Date            | `date`          | Haircut, Doctor Visit, Last Cheat Day                 |
| 📅🕒 Date & Time   | `datetime`      | Last Workout, Medication Taken, Last Cigarette        |
| ✏️ Short Text      | `text`          | Daily Quote, Gratitude, Weather                       |
| 📝 Long Text       | `textarea`      | Journal, Notes, Dream Log, Daily Reflection           |
| 📋 Choice          | `enum`          | Mood, Energy Level, Sleep Quality, Weather            |
| ⏱️ Duration        | `time-duration` | Reading, Study, Walking, Exercise, Meditation         |
| ⭐ Rating           | `rating`        | Productivity, Sleep Quality, Stress Level, Day Rating |

---

## Daily Record

Each calendar day has exactly one record.

Example:

```json
{
    "date": "2026-06-25",
    "entries": {
        "weight": 72.8,
        "bedtime": "22:30",
    }
}
```

Single-value trackers store one value.

Multiple-entry trackers store an array.

---

# Cloudflare Worker KV Storage

## Tracker Definitions

```
Key

["trackers", "<trackerId>"]
```

Example

```
["trackers","weight"]
```

---

## Daily Records

```
Key

["daily", "2026-06-25"]
```

Each date has one object.

---

# REST APIs

## Tracker APIs

### Get all trackers

```
GET /api/trackers
```

Response

```json
[
    {
        "id":"weight",
        "name":"Weight",
        "type":"number",
        "unit":"kg",
        "multiple":false
    }
]
```

---

### Create tracker

```
POST /api/trackers
```

Request

```json
{
    "id":"noJunkFood",
    "name":"No Junk Food",
    "type":"boolean",
    "multiple":false
}
```

Response

```json
{
    "success": true
}
```

---

### Update tracker

```
PUT /api/trackers/{trackerId}
```

Request

```json
{
    "name":"Daily Weight"
}
```

---

### Delete tracker

```
DELETE /api/trackers/{trackerId}
```

---

# Daily APIs

## Get daily record

```
GET /api/daily/{date}
```

Example

```
GET /api/daily/2026-06-25
```

Response

```json
{
    "date":"2026-06-25",
    "entries": {
        ...
    }
}
```

---

## Update a single tracker

```
PUT /api/daily/{date}/{trackerId}
```

Examples

```
PUT /api/daily/2026-06-25/weight
```

Request

```json
{
    "value":72.8
}
```

---

```
PUT /api/daily/2026-06-25/mood
```

Request

```json
{
    "value":"😊"
}
```

---

```
PUT /api/daily/2026-06-25/meditation
```

Request

```json
{
    "value":true
}
```

Response

```json
{
    "success":true
}
```

---

## Append to a multi-entry tracker

```
POST /api/daily/{date}/{trackerId}
```

Example

```
POST /api/daily/2026-06-25/water
```

Request

```json
{
    "value":1
}
```

Existing

```json
[1,2]
```

Result

```json
[1,2,1]
```

Response

```json
{
    "success":true
}
```

---

## Replace all values of a multi-entry tracker

```
PUT /api/daily/2026-06-25/water
```

Request

```json
{
    "value":[1,1,2,1]
}
```

---

## Delete a tracker entry

```
DELETE /api/daily/{date}/{trackerId}
```

Example

```
DELETE /api/daily/2026-06-25/weight
```

Response

```json
{
    "success":true
}
```

---

# Statistics APIs

## Overall statistics

```
GET /api/stats
```

---

## Weekly statistics

```
GET /api/stats/weekly
```

---

## Monthly statistics

```
GET /api/stats/monthly
```

---

## Tracker statistics

```
GET /api/stats/tracker/{trackerId}
```

Example

```
GET /api/stats/tracker/weight
```

---

# Frontend

The frontend is completely driven by tracker definitions.

Startup flow:

1. Load tracker definitions.
2. Load today's daily record.
3. Generate the UI dynamically.
4. User updates a tracker.
5. Frontend sends only the changed value.
6. Backend updates the daily record.
7. UI refreshes with the updated data.

The frontend never needs to know the internal structure of the daily document.

---

# Design Principles

* Metadata-driven architecture
* One daily document per date
* One tracker definition per tracker
* Dynamic UI generation
* Incremental updates for individual trackers
* Extensible without schema changes
* Minimal REST API
* Cloudflare Worker KV as the single data store
* Self-hosted and lightweight
* Mobile-friendly interface
* Professional Apple like UI.
