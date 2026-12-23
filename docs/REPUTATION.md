# Reputation & Credibility System

Poliglotta uses a transparent, teacher-anchored reputation system to keep lesson quality high, prioritize community reports, and reward thoughtful contributors—without collecting email addresses or exposing private data.

## How It Works

1. **Community votes (`👍 Clear & helpful` / `👎 Needs work`)**
   - Signed-in learners can vote on lessons and quiz questions directly after reading or answering.
   - Each vote is weighted by the voter's current **credibility multiplier** (`0.40×` to `3.00×`, starting at `1.00×`).

2. **Teacher priority queue**
   - Items flagged most often as unclear or incorrect—weighted by the credibility of voters—automatically rise to the top of the **Review Queue** for teachers, moderators, and admins.
   - Formula per item:

     ```text
     priority = SUM(weight × factor) + count(bad_votes)
     rating 1 → 3.0, 2 → 2.0, 3 → withdraw vote, 4 → −0.4, 5 → −0.6
     ```

3. **Teacher verdicts settle scores**
   - Verified teachers, moderators, and admins act as the ground truth when reviewing an item with one of three actions:
     - **Confirm: correct (`correct`)**
     - **Needs fix / wrong (`wrong`)**
     - **Edited (`edited`)**
   - The first verdict after each vote settles it. Repeating the verdict does not settle the same vote again. Each teacher receives one agreement bonus per item and matching verdict.

     | Teacher verdict | Learner vote | Credibility change | XP gained |
     |---|---|---:|---:|
     | `correct` | `good` (aligned) | `+0.12` | `+25 XP` |
     | `correct` | `bad` (misaligned) | `-0.10` | `0 XP` |
     | `wrong` / `edited` | `bad` (aligned) | `+0.15` | `+30 XP` |
     | `wrong` / `edited` | `good` (misaligned) | `-0.08` | `0 XP` |

4. **Teacher consensus bonus**
   - If two or more different teachers record the **same verdict** on an item, every agreeing teacher earns an extra **`+0.10` credibility** and **`+40 XP`**.

5. **Bounds & safety**
   - Credibility is always clamped between **`0.40×`** (minimum) and **`3.00×`** (maximum).
   - No single user can dominate the queue, and every teacher edit is stored in `content_revisions` for granular rollback.

## Levels & Avatar Badges

As your XP and credibility grow, your profile automatically levels up and earns a colored ring around your avatar:

| Level | Badge | Avatar Ring | Requirements |
|---:|---|---|---|
| **1** | **Apprendista** (*Apprentice*) | Slate | Default (`0+ XP`) |
| **2** | **Esploratore** (*Explorer*) | Copper | `100+ XP` |
| **3** | **Revisore** (*Reviewer*) | Emerald | `300+ XP` and credibility ≥ `1.20×` |
| **4** | **Mentore** (*Mentor*) | Gold | `700+ XP` and credibility ≥ `1.50×` |
| **5** | **Maestro** (*Master*) | Royal | `1500+ XP` and credibility ≥ `2.00×` |

## Privacy & Leaderboard

- Public profiles are **opt-in** (`public_profile = 0` by default).
- The contributor leaderboard shows only your chosen **username**, role, level/badge, XP, approved contributions, and optional `https://` links (website, GitHub, LinkedIn).
- No email addresses are required to sign up or ever shown publicly.
