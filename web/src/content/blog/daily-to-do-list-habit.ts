import type { BlogPost } from "./types";

export const post: BlogPost = {
  slug: "daily-to-do-list-habit",
  title: "A Simple Daily To-Do List Habit That Actually Sticks",
  description:
    "Capture everything, pick three priorities, time-box your day and review each evening. A low-effort planning routine, plus how to run it in Snapdeft Notes.",
  category: "productivity",
  tags: ["to-do list", "daily planning", "habits", "productivity", "reminders"],
  published: "2026-10-17",
  emoji: "notepad",
  cover: "/blog/daily-to-do-list-habit.webp",
  tools: ["notes"],
  body: `Most to-do lists fail for the same reason: they turn into a long, guilt-inducing pile of everything you might ever do. You look at forty items, feel tired, and do whatever is loudest instead. A daily list works when it is small, chosen on purpose and reviewed every day. This article lays out a simple habit with five parts (capture, choose, time-box, review and remind) and shows how to run it in [Snapdeft Notes](/tools/notes) without adding another complicated system to your life.

## Why a daily list beats a master list

A master list is useful as storage. It holds every task, idea and errand so your brain doesn't have to. But it is a poor guide to what to do *today*, because it doesn't tell you what matters most, what is urgent, or what is realistic in the hours you actually have.

A daily list is a short selection from that storage. It answers one question: "What will I do today?" Keeping the two separate is the core of the habit. You capture freely into one place and choose carefully into the other.

## Part 1: Capture everything, everywhere

Tasks arrive at bad moments: in the shower, on a walk, halfway through a meeting. If capturing them takes effort, you'll skip it and rely on memory, which is exactly what a list is supposed to replace.

Make capture as fast as possible:

- Keep one inbox list for anything that isn't scheduled yet
- Write tasks as actions with a verb, such as "Email Sam the invoice" instead of "Sam invoice"
- Don't sort or prioritize while capturing; just get it down
- Use your voice when typing is awkward

In Snapdeft Notes, you can add a to-do in a few taps and organize to-dos into separate lists, each with its own name and emoji, such as Work, Home or Errands. If you'd rather talk than type, the **voice to-do** feature ✦ lets you speak a rambling list of things and turns it into separate to-dos, picking up due dates when you mention them ("call the dentist tomorrow morning"). For a fuller version of that routine, see [from voice notes to to-do lists](/blog/voice-notes-to-to-do-lists).

## Part 2: Choose three priorities

Each morning, or the evening before, pick **three** things that would make the day a success. Not ten. Three is small enough to be realistic and large enough to feel like progress.

When choosing, ask:

1. What has a real deadline today or tomorrow?
2. What would make tomorrow easier if I did it today?
3. What important task have I been avoiding?

Everything else can stay in the inbox or be scheduled for another day. You'll often finish your three and pick up extras, which feels far better than ending the day with thirty unfinished items.

In Notes, give your top three a **due date of today** and a **high priority**. The Today view shows what is due today, along with anything overdue, so it becomes your daily list automatically. Upcoming shows what is scheduled for later, so tasks you push to another day don't disappear.

> Keep priority meaningful. If every task is marked high priority, none of them are. Reserve it for the few that would genuinely make the day count.

## Part 3: Time-box the important work

A list tells you *what* to do. Time-boxing tells you *when*. Give each of your three priorities a specific block of time, for example "9:30 to 10:30: draft the proposal", and treat that block like a meeting with yourself.

A few practical tips:

- Put the hardest task in the part of the day when you think most clearly
- Make blocks a little longer than you expect to need; most tasks take longer than planned
- Leave gaps for email, messages and interruptions rather than pretending they won't happen
- Break large tasks into smaller steps so a single block has a clear finish line

Notes lets you set a due time as well as a date, and add **subtasks** to a to-do so a big job like "Prepare quarterly report" can be split into "Pull the numbers", "Write the summary" and "Send for review". Ticking off subtasks during a time-box makes progress visible.

## Part 4: Review in the evening

The habit only sticks if you close the loop. Spend five minutes at the end of the day:

1. Tick off what you finished
2. Move anything unfinished to a new date, or delete it if it no longer matters
3. Look at tomorrow and pick your three priorities
4. Empty your inbox list into real tasks with dates, or let them wait

This short review is what keeps the list trustworthy. A list full of stale, overdue items quietly teaches you to ignore it. The Done view in Notes keeps a record of what you completed, which can be encouraging on days that felt unproductive, and you can clear completed to-dos when you no longer need them.

| Time | What to do | How long |
|---|---|---|
| Morning (or the night before) | Choose three priorities and give them times | 5 minutes |
| During the day | Capture new tasks to the inbox without sorting | Seconds each |
| Evening | Tick off, reschedule, pick tomorrow's three | 5 minutes |

## Part 5: Let reminders do the remembering

Reminders are useful for two things: tasks tied to a specific time, and the habit itself.

For individual tasks, add a reminder to a to-do so you are nudged at the right moment, such as "Leave for the appointment" at 2:15. For the habit, Notes has a **daily reminder** you can set for a chosen time and specific days of the week, such as 8:00 on weekdays, as a prompt to open your list and plan. You can pick a reminder tone and turn on system notifications if your device allows them.

One honest limitation: in a web browser, reminders can only appear while the site or installed web app is open, because browsers restrict background notifications. If you rely on reminders, the iPhone and Android apps are the more dependable option.

## How Snapdeft Notes fits in

Snapdeft Notes is free and unlimited because it runs on your device, and your notes and to-dos stay there rather than being stored on Snapdeft's servers. Optional AI features are marked with ✦; voice to-do is one of them and uses AI credits, with a few free each day and more on the Plus and Pro plans. When you use it, only the recording or text you choose is sent to an AI provider to extract the tasks, and Snapdeft doesn't store it.

Beyond to-dos, Notes also holds regular notes with colors, pinning and checklists, so meeting notes and shopping lists can live next to your tasks. If you capture tasks from meetings, our guide to [recording meeting notes](/how-to/record-meeting-notes) pairs well with this routine.

## Wrapping up

A daily to-do list habit doesn't need a special method or an expensive app. Capture everything in one place, choose three priorities, give them time on your calendar, and spend five minutes each evening closing the loop. Start tomorrow morning with just three tasks, and adjust the routine once you've lived with it for a week or two.`,
  faq: [
    {
      q: "Why only three priorities a day?",
      a: "Three is a small enough number to finish on most days, which keeps the list motivating rather than discouraging. It's a guideline, not a rule. If you finish early, pick more from your inbox.",
    },
    {
      q: "Do reminders work when the browser is closed?",
      a: "Not reliably. On the web, reminders can only show while the Snapdeft site or installed web app is open, because browsers limit background notifications. The iPhone and Android apps are better if you depend on reminders.",
    },
    {
      q: "Is Snapdeft Notes free?",
      a: "Yes. Notes and to-dos are free and unlimited and stay on your device. The optional voice to-do feature, marked with ✦, uses AI credits, with a few free each day and more on the Plus and Pro plans.",
    },
  ],
};
