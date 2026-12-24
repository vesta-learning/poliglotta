# Reputation & Credibility System

Poliglotta uses a transparent, teacher-anchored reputation system to keep lesson quality high, prioritize community reports, and reward thoughtful contributors—without collecting email addresses or exposing private data.

## How It Works

1. **Community votes (`👍 Clear & helpful` / `👎 Needs work`)**
   - Signed-in learners can vote on lessons and quiz questions directly after reading or answering.
   - Each vote takes the higher of the voter's current **credibility multiplier** and their strongest assigned role's weight. Credibility ranges from `0.40×` to `3.00×` and starts at `1.00×`. Role weights are student 1, contributor and moderator 1.5, teacher, editor and administrator 3. Multiple roles produce a single weight. Contribution voting also factors in Elo-adjusted credibility.

2. **Teacher priority queue**
   - Items flagged most often as unclear or incorrect—weighted by the credibility of voters—automatically rise to the top of the **Review Queue** for teachers, editors, and admins.
   - Formula per item:

     ```text
     priority = SUM(weight × factor) + count(bad_votes)
     rating 1 → 3.0, 2 → 2.0, 3 → withdraw vote, 4 → −0.4, 5 → −0.6
     ```

3. **Teacher verdicts settle scores**
   - Verified teachers, editors, and admins act as the ground truth when reviewing an item with one of three actions:
     - **Confirm: correct (`correct`)**
     - **Needs fix / wrong (`wrong`)**
     - **Edited (`edited`)**
   - The first independent verdict after a vote settles it. Each user can receive a settlement once per item. A reviewer’s own verdict gives them no voter reward or trust-chain bonus, including on contributions. Five independently confirmed aligned votes earn the contributor role for students. Each account can earn one direct vote settlement or teacher agreement bonus per item. A teacher who has reviewed the item cannot subsequently receive a direct voter settlement on it.

     | Teacher verdict | Learner vote | Credibility change | XP gained |
     |---|---|---:|---:|
     | `correct` | `good` (aligned) | `+0.12` | `+25 XP` |
     | `correct` | `bad` (misaligned) | `-0.10` | `0 XP` |
     | `wrong` / `edited` | `bad` (aligned) | `+0.15` | `+30 XP` |
     | `wrong` / `edited` | `good` (misaligned) | `-0.08` | `0 XP` |

4. **Teacher consensus bonus**
   - When at least two distinct reviewers share the same latest verdict on an item, each eligible reviewer earns an extra **`+0.10` credibility** and **`+40 XP`**.

5. **Bounds & safety**
   - Credibility is always clamped between **`0.40×`** (minimum) and **`3.00×`** (maximum).
   - Each reviewer’s latest verdict replaces their crowd vote in the weighted evidence for the item. Positive and negative evidence each start at 2, then add crowd vote weights and 3 for each respective independent reviewer verdict. Reliability is 100 × positive evidence divided by total evidence, rounded to the closest percentage. Level confidence is the average of item reliability scores. The review queue uses the same evidence. The review console saves edits independently from verdicts, with a reason and version history for comparison and restoration.

Independent accounts can still coordinate votes or matching verdicts across items. These checks enforce per-account eligibility and do not establish reviewer independence. Concurrent settlements require further transaction-level hardening.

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
