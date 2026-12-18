# Piano Quest

A gamified piano practice app for one young pianist. Practice earns XP, levels, ranks and music coins. Coins buy real rewards that a parent approves, and there are bingo, boss battles, badges and surprise wild monsters along the way.

It runs in the browser. Add it to the Home Screen on an iPad or phone and it behaves like an app. Progress syncs between the family's devices through a small Firebase database and still works offline.

## First-time setup (once, on a parent's phone)

1. Open the site and type the player's first name. Tap **Create our game**.
2. The game shows your **family link** and a QR code. That link is the key to your family's game. Keep it in the family.
3. On the player's iPad, scan the QR code with the camera (or send her the link). In Safari, tap **Share**, then **Add to Home Screen**.
4. Do the same on your own phone so you can approve rewards and send monsters.
5. Open the **Parent corner** (the key icon, top right) and set a 4-digit parent code she doesn't know. Until you do, the game shows a reminder banner.

To add another device later, open **Parent corner → Add a device** for the link and QR code again.

## If something goes wrong

**A device opens the setup screen instead of the game.** That device lost its family link (for example, Safari's website data was cleared). Open the link again from Parent corner → Add a device on another device. Don't create a new game, because that starts a separate, empty one.

**Forgot the parent code.**
1. In the [Firebase console](https://console.firebase.google.com/), open the project, then **Firestore Database → families**.
2. Open the document whose ID matches the text after `?f=` in your family link.
3. Change the `pin` field to an empty value.
4. Add 1 to the `updatedAt` number (for example, change the last digit from 3 to 4) so devices that are already open pick up the change.
5. Then open Parent corner and set a new code.

**The clock on a device was changed.** If XP or quests show up dated in the future, Parent corner shows a warning with a button to remove that activity.

## How it's built

- `index.html`: the whole game (one page).
- `cloud.js`: connects the game to Firestore, using anonymous sign-in and an offline cache, and handles the first-time setup screen.
- `firebase-config.js`: this project's Firebase web config. It identifies the project; it is not a password.
- `firestore.rules`: database rules. A device can read and write only the one family document whose long random ID it knows, and it can't list other families.
- `sw.js`: lets the game open offline. **Bump `VERSION` whenever you change any file**, or devices keep the old copy.
- `art/`, `icons/`: game art and Home Screen icons.
- `vendor/`: Firebase SDK 13.4.0 and a QR code generator, bundled so the site loads no third-party scripts.

### Firebase project settings

- **Authentication → Sign-in method:** Anonymous turned on.
- **Authentication → Settings → Authorized domains:** the GitHub Pages domain (`<user>.github.io`).
- **Firestore:** production mode, with the rules from `firestore.rules` published.

Hosting is GitHub Pages (main branch, root folder). The free tiers of GitHub Pages and Firebase cover this easily.

[Guitar Quest](https://github.com/tylergrote/guitar-quest) runs on this same engine, website and Firebase project. Its family documents say `app: "guitar"` (Piano Quest's say `app: "piano"`, or nothing for the first family). Each game keeps its own storage and offline cache, and a family link opened in the wrong game moves to the right one.

### Players

One family link can hold several players. The first player's save is the family document itself, so a family set up before players existed keeps all its progress. Each added player gets a save of their own (`<family ID>-<player ID>`), and the shared list of names, pictures (`art/av-a.png`, `av-b.png`, `av-c.png`), order and the family's parent code lives in `<family ID>-roster`. Each device remembers which player it is on; when there is more than one player, the game opens on a *Who's playing?* screen, and the player's picture at the top switches players. A parent adds, renames, reorders and removes players in the Parent corner. Removing a player only hides them: adding the same name again brings their progress back.

Each Piano Quest player is **Beginner** or **Intermediate**, set in the Parent corner. Beginner is for someone just starting: 15-minute sessions, finger warm-ups, finding notes, one hand at a time, then hands together, with easier badges, bosses, bingo, monthly challenges and monsters (the same art and ranks). Intermediate is the original game.
