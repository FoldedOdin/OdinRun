import { Box, Card, Typography, Chip } from "@mui/joy";
import { formatDistanceToNow } from "date-fns";

export default async function RunnersPage() {
  const apiUrl = process.env.API_URL || "http://localhost:3000";
  let runners = [];
  try {
    const res = await fetch(`${apiUrl}/api/runners`, { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      runners = data.runners || [];
    }
  } catch (err) {
    console.error("Failed to fetch runners", err);
  }

  return (
    <Box sx={{ p: 4 }}>
      <Typography level="h2" sx={{ mb: 4 }}>Runner Fleet</Typography>
      <Box sx={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))", gap: 3 }}>
        {runners.map((runner: any) => (
          <Card key={runner.id} variant="outlined" sx={{ p: 3 }}>
            <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", mb: 2 }}>
              <Typography level="title-lg">{runner.name || runner.id.substring(0, 8)}</Typography>
              <Chip 
                color={runner.status === "online" ? "success" : runner.status === "draining" ? "warning" : "neutral"}
                variant="soft"
                size="sm"
              >
                {runner.status}
              </Chip>
            </Box>
            
            <Box sx={{ mb: 2 }}>
              <Typography level="body-sm" sx={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Platform:</span>
                <strong>{runner.platform} {runner.architecture}</strong>
              </Typography>
              <Typography level="body-sm" sx={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Active Runs:</span>
                <strong>{runner.activeRuns} / {runner.maxConcurrentRuns}</strong>
              </Typography>
              <Typography level="body-sm" sx={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Last Heartbeat:</span>
                <strong>{formatDistanceToNow(new Date(runner.lastHeartbeatAt), { addSuffix: true })}</strong>
              </Typography>
            </Box>

            {runner.labels && runner.labels.length > 0 && (
              <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap", mt: 'auto' }}>
                {runner.labels.map((l: string) => (
                  <Chip key={l} variant="outlined" size="sm">{l}</Chip>
                ))}
              </Box>
            )}
          </Card>
        ))}
        {runners.length === 0 && (
          <Typography level="body-md" color="neutral">No runners registered yet.</Typography>
        )}
      </Box>
    </Box>
  );
}
