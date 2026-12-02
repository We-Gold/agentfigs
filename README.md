# agentfigs

Make figures for your project with an AI agent. This is not meant to enable low-quality AI slop, but to systematize creating an envisioned design using AI.

## 1. Set up

Requires Node.js 22 or later. From your project's root folder:

```
npm create agentfigs
```

This adds a `figures/` folder with everything the agent needs.

## 2. Open the dashboard

```
cd figures
npm run dashboard
```

Browse, tag and export figures. It updates live as the agent works.

## 3. Ask an agent for figures

Start your agent inside `figures/`:

```
cd figures
claude        # or codex, or any agent that reads AGENTS.md
```

Then just ask:

```
Make a figure for a 16:9 slide showing our data pipeline: raw data → cleaning → model → results.
```

```
In the pipeline figure, highlight the model step and make the arrows shorter.
```

```
Turn results/scores.csv into a bar chart sized for a paper column.
```

```
Export every final figure as PNG and PDF.
```

The agent checks each figure by rendering it before calling it done.

## 4. Export

```
npm run export                                   # all figures
npm run export -- pipeline --formats png,svg     # one figure, chosen formats
```

Files go to `figures/exports/`. Set the default formats and PNG resolution under **Export settings** in the
dashboard.

## Update

```
npm run upgrade
```

## Additional Features

- The `agentfigs` library is used by default for the dashboard and server and such, but you can also use `eject` to copy a part into your repo so you can customize it. 
- You can fully customize the theme and styles, and if you want to customize things further or add your own design library, just talk to your agent!