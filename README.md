# NBA Research Journal

This guide sets up the Milestone 4 app on Windows from a fresh copy of the project folder.

## 1. Set up MySQL

Install **Node.js 22 or newer** and **MySQL Community Server**. During MySQL setup, keep the default port **3306** and set a password for the `root` account.

Open **MySQL Command Line Client** from the Start menu and enter your MySQL password. Run these two commands in order, replacing `C:/path/to/project` with the full path to your project folder. Use forward slashes in the path.

```sql
SOURCE C:/path/to/project/sql/schema.sql
SOURCE C:/path/to/project/sql/data.sql
```

If you already loaded the team’s `nba_app` database, skip those two commands. To check that the data is ready, run:

```sql
SELECT COUNT(*) FROM nba_app.player;
```

You should see **42**.

## 2. Start the app

Open PowerShell in the project folder. It’s the folder that contains `package.json`. Run:

```powershell
npm.cmd ci
npm.cmd run build
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\start-local.ps1
```

Enter the same MySQL password at the hidden prompt. Leave PowerShell open and visit [http://127.0.0.1:3000](http://127.0.0.1:3000). Press **Ctrl+C** in PowerShell when you want to stop the app.

## 3. Check the four demo features

1. **Players.** The page shows **42 players**.
2. **Search.** Search for **Andre Williams**. His row should be the only result. Click **Clear** to bring back all 42.
3. **Report.** Click **Run report** under **Active injuries by team**. You should see **30 teams**, with **CHI** first at **2 active injuries**.
4. **Add prediction.** Enter an unused prediction ID such as `480101`, user ID `3`, game ID `999999`, winning team ID `5`, and a short reason. Click **Save prediction**. You should see a foreign-key error. Change the game ID to `21` and save again. The page should confirm the save. If someone already used `480101` in your database, choose another unused prediction ID.
