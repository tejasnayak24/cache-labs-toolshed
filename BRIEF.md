# Toolshed take-home: brief

## The situation

Toolshed is the app for a neighborhood tool library. Staff use the portal at the desk. Members use the phone app. It works, but members are leaving. Some are charged unfairly, some cannot get the tools they want, and some we do not understand yet.

You have one day to make members want to stay. That means four things: **fix** what is broken, **build** what members ask for, **work out** what we have missed, and **check** a teammate's work. They overlap, so you will juggle them.

Two promises hold through all of it. The portal and the app must always agree with each other and with the server. And nothing that works today may stop working. When something is not finished, say so plainly.

## The four parts

| Part | In two lines |
|---|---|
| 1. Fix | Members say they were charged late fees although they returned on time, and the portal and the app show different balances. Find out why and fix it. |
| 2. Build | Add a waitlist for tools that are fully booked. Members join in the app, staff manage the queue in the portal. |
| 3. Invent | We give you six months of bookings and member comments. Work out what would make members stay, propose it on paper, then ship the smallest useful version in both the portal and the app. |
| 4. Check | A teammate says a branch is done and all tests pass. Test it against its own list and post your review. Then fix what fails and merge it, so that everything works together. |

The full text of each part is in the `issues` folder. `README.md` has the setup steps and the rules of the library. Those rules are the final word.

## How it works

- Your deadline is in the email that brought you this pack. What you have pushed by then is what we review.
- Use any AI tools you like. Free ones are enough. Claude, ChatGPT, Gemini and Copilot are examples. Nothing here needs a paid plan or a key.
- You do not need to finish everything.
- You may get a message from us during the day. Reply to it and act on it.

## How to hand in

1. Unzip the folder and open a new **private** repository on GitHub. Push the whole folder to it, including the `damage-reports` branch (`git push --all`).
2. Invite `saiman-cl` as a collaborator on that repository.
3. Create four issues in your repository, one for each file in the `issues` folder, with the text pasted in.
4. For each part, work on its own branch and open its own pull request. For Part 4, open a pull request from `damage-reports` into `main` and post your review there first. Then fix what fails and merge it.
5. Make one screen recording of up to 10 minutes. One take, no editing, and talk while you record. Your face is not needed. Any free tool is fine. Show:
   - the portal and the app working (the app on your own phone if you can);
   - one waitlist flow from start to end;
   - the teammate's branch after you merged it;
   - a short walk through your own code: one part you are sure of, one you are not, and one thing your AI tools got wrong.

   Put the unlisted link in `NOTES.md` and in your reply. We judge whether you ran it and understand it, never polish, accent or device. If we need to see more, we will schedule a call for a demo.
6. Reply to that email with the link to your repository and the link to your recording before the deadline.

## Working rules

- **Write on the issue.** Post decisions, questions and progress on the issue for that part, as a colleague would. Nobody answers questions about the task. If you are stuck, write down your assumption and carry on.
- **Tests pass before you merge.** Run `npm test` and keep it green. Add tests for what you build or fix.
- **Show how you tested.** Each pull request says what you ran and what you saw, with output or a screenshot.
- **Do not rewrite the app.** Work with the code that is there.

## At the end: one page

Add a page called `NOTES.md` to your repository. It covers four things:

1. How you used your AI tools and how you split the work.
2. What the tools got wrong, and how you noticed.
3. What is not finished or not certain.
4. The link to your recording.

## What we look at

We care most about whether the work is true and checked: the money comes out right, both screens agree, and tests prove it. We also look at how clearly you decide and explain, and how you handle what the issues leave open. A truthful account of what is unfinished beats a polished claim that everything works.

## This is an evaluation only

Toolshed is an invented product made for this exercise. It is not a real system and nobody will use your work for anything real. Your work stays yours. We read it and run it only to review it. We will not publish it or use it in any product. Please keep your repository private.
