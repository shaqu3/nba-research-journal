# NBA Applications

CS 480 Database Systems term project — lightweight Express + `mysql2` + React frontend backed by MySQL.

## 1. Set up MySQL

Install **Node.js 22 or newer** and **MySQL Community Server** (default port **3306**).

### macOS / Linux

```bash
# macOS (Homebrew)
brew install mysql
brew services start mysql

# Load schema and seed data from the repository root
mysql -u root < sql/schema.sql
mysql -u root < sql/data.sql
```
*(Add `-p` if your `root` account has a password.)*

### Windows

Open **MySQL Command Line Client** from the Start menu, enter your MySQL password, and run (replacing `C:/path/to/project` with forward slashes):

```sql
SOURCE C:/path/to/project/sql/schema.sql
SOURCE C:/path/to/project/sql/data.sql
SOURCE C:/path/to/project/sql/queries.sql
```

### Verify the database

```sql
SELECT COUNT(*) FROM nba_app.player;
```

You should see **42**. You can also run all 13 Deliverable 4 queries with `mysql -u root < sql/queries.sql`.

## 2. Install, build, and start the app

### macOS / Linux

```bash
npm ci
npm run build
DB_PASSWORD="" npm start
```
*(Set `DB_PASSWORD="your-password"` if your MySQL `root` user has a password. Optional overrides: `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_NAME`, `PORT`.)*

### Windows (PowerShell)

```powershell
npm.cmd ci
npm.cmd run build
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\start-local.ps1
```

Visit [http://127.0.0.1:3000](http://127.0.0.1:3000). Press **Ctrl+C** to stop the server.

## 3. Check the four demo features

1. **Players.** The **Players & Search** tab shows **42 players** read live from MySQL.
2. **Search.** Search for **Andre Williams** (parameterized `LIKE ?`). Only his row appears; click **Clear** to restore all 42.
3. **Report.** Open **Active Injuries Report** and click **Run report** (D4 Query Q8 / R24). You should see **30 teams**, with **CHI** first at **2 active injuries** and **LAL** second at **1**.
4. **Add prediction.** Open **Add Prediction** and test constraint handling:
   - **Foreign-key violation:** Enter prediction ID `480101`, user ID `999999`, game ID `21`, winning team ID `5`, and a short reason → MySQL rejects it with `ER_NO_REFERENCED_ROW_2`.
   - **Trigger rule (R19):** Change user ID to `3` and winning team ID to `1` (or game ID to `999999`) → the `prediction_winner_in_game` trigger rejects it with `ER_SIGNAL_EXCEPTION` (`R19: predicted winner does not play in this game`).
   - **Valid insert:** Set user ID `3`, game ID `21`, winning team ID `5` (`CHI`) and save → confirms the save and adds the row live to **Recent winner predictions**. (Pick another unused prediction ID if `480101` already exists.)
