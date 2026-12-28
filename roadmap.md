# Roadmap

- [ ] Features of the bot's original dashboard still not in this one: ban appeals (public appeal page and review inbox), per-command role permissions, dragging the parts of a welcome card to a new place, Honey Pot statistics, public ticket transcripts, a picture preview of the music player, other languages. Appeals and transcripts need visitors to sign in with Discord, which waits on the user's Discord app keys; per-command permissions wait on the bot offering a hook for them.
- [ ] Check the dashboard as a real invited viewer and editor account. Waits on a second account to sign in with.
- [ ] First run against the real bot: confirm the add-on connects, applies changes and sends statistics. Waits on the user putting the bot online with the newest add-on file.
- [ ] Post a real Honey Pot warning once: the dashboard request and the add-on call are checked, the bot's own Honey Pot code was stood in for during the practice run. Waits on the real bot being online.
- [ ] Try emojis and blocked pictures once against the real bot and Discord: the practice run used the bot's own picture filter but a stand-in for Discord's emoji list. Waits on the real bot being online with add-on 2.3.0.
- [ ] The user asked to have the Discord bot run for them. It cannot run in this project; it needs the user's own host. Explain the steps to start it with the add-on; waits on the user's host.
- [ ] Draw one welcome card preview with the real bot: the practice run used the bot's own renderer with a stand-in drawing library. Waits on the real bot being online with add-on 2.4.0.
- [ ] The user reports the Honey Pot page is not working: find out what fails there and fix it.
- [ ] Channel editor: rename channels and categories with emojis, topic, slow mode, moving, creating; done by the bot.
- [ ] Bot activity page: the rotating activities the bot shows, as in the original dashboard.
