import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";

function Players() {
  const [players, setPlayers] = useState(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [input, setInput] = useState("");
  const [search, setSearch] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    async function loadPlayers() {
      try {
        const query = search ? `?${new URLSearchParams({ q: search })}` : "";
        const response = await fetch(`/api/players${query}`, { signal: controller.signal });
        if (!response.ok) throw new Error("Players request failed");
        const rows = await response.json();
        if (!controller.signal.aborted) setPlayers(rows);
      } catch {
        if (!controller.signal.aborted) setError(true);
      }
    }
    void loadPlayers();
    return () => controller.abort();
  }, [attempt, search]);

  function retry() {
    setPlayers(null);
    setError(false);
    setAttempt((previous) => previous + 1);
  }

  function submitSearch(event) {
    event.preventDefault();
    setSearch(input.trim());
    retry();
  }

  function clearSearch() {
    setInput("");
    setSearch("");
    retry();
  }

  return (
    <main>
      <header>NBA Research Journal</header>
      <h1>Players</h1>
      <form onSubmit={submitSearch}>
        <label htmlFor="player-name">Player name</label>
        <div className="search-controls">
          <input id="player-name" type="search" maxLength={80} value={input}
            onChange={(event) => setInput(event.target.value)} />
          <button type="submit">Search</button>
          <button type="button" onClick={clearSearch}>Clear</button>
        </div>
      </form>
      {error ? (
        <div role="alert">
          <p>Could not load players from MySQL.</p>
          <button type="button" onClick={retry}>Try again</button>
        </div>
      ) : (
        <p role="status">
          {players === null && "Loading players…"}
          {players?.length === 0 && (search ? `No players match “${search}”.` : "No players found.")}
          {players?.length > 0 && (
            `${players.length} ${players.length === 1 ? "player" : "players"}${search ? ` matching “${search}”` : ""}`
          )}
        </p>
      )}
      {players?.length > 0 && (
        <table aria-label="Players">
          <thead>
            <tr><th scope="col">Player ID</th><th scope="col">Name</th></tr>
          </thead>
          <tbody>
            {players.map(({ player_id, name }) => (
              <tr key={player_id}><td>{player_id}</td><td>{name}</td></tr>
            ))}
          </tbody>
        </table>
      )}
      <InjuryReport />
      <PredictionForm />
    </main>
  );
}

function InjuryReport() {
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);

  async function runReport() {
    setLoading(true);
    setReport(null);
    setError(false);
    try {
      const response = await fetch("/api/reports/active-injuries");
      if (!response.ok) throw new Error("Report request failed");
      setReport(await response.json());
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }

  return (
    <section aria-labelledby="injury-report">
      <h2 id="injury-report">Active injuries by team</h2>
      <button type="button" disabled={loading} onClick={runReport}>Run report</button>
      {loading && <p role="status">Loading report…</p>}
      {error && <p role="alert">Could not load the injury report from MySQL.</p>}
      {report && (
        <>
          <p role="status">As of {report.reportDate}. {report.teams.length} teams.</p>
          {report.teams.length > 0 && (
            <table aria-labelledby="injury-report">
              <thead>
                <tr>
                  <th scope="col">Team</th><th scope="col">Active injuries</th>
                  <th scope="col">Injured players</th><th scope="col">Severe injuries</th>
                </tr>
              </thead>
              <tbody>
                {report.teams.map((team) => (
                  <tr key={team.abbreviation}>
                    <th scope="row">{team.abbreviation}</th>
                    <td>{team.active_injuries}</td><td>{team.injured_players}</td>
                    <td>{team.severe_injuries}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </>
      )}
    </section>
  );
}

function PredictionForm() {
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function savePrediction(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    const prediction = {
      prediction_id: Number(fields.get("prediction_id")),
      user_id: Number(fields.get("user_id")),
      game_id: Number(fields.get("game_id")),
      winner_team_id: Number(fields.get("winner_team_id")),
      reasoning: fields.get("reasoning"),
    };
    setSaving(true);
    setMessage("");
    setError("");
    try {
      const response = await fetch("/api/predictions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(prediction),
      });
      const result = await response.json();
      if (!response.ok) {
        setError(result.code ? `${result.error} (${result.code})` : result.error);
        return;
      }
      setMessage(`Prediction ${result.prediction_id} saved to MySQL.`);
    } catch {
      setError("Could not confirm the save. Check the prediction ID in MySQL before trying again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section aria-labelledby="prediction-title" id="add-prediction">
      <h2 id="prediction-title">Add prediction</h2>
      <form onSubmit={savePrediction}>
        <fieldset disabled={saving} aria-label="Winner prediction">
          <div className="prediction-fields">
            {[
              ["prediction_id", "Prediction ID"],
              ["user_id", "User ID"],
              ["game_id", "Game ID"],
              ["winner_team_id", "Winning team ID"],
            ].map(([name, label]) => (
              <label key={name}>
                {label}
                <input name={name} type="number" min="1" max="2147483647" required />
              </label>
            ))}
          </div>
          <label>
            Reason
            <textarea name="reasoning" maxLength={2000} rows={3} required />
          </label>
          <button type="submit">{saving ? "Saving…" : "Save prediction"}</button>
        </fieldset>
      </form>
      {message && <p role="status">{message}</p>}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}

createRoot(document.getElementById("root")).render(<Players />);
