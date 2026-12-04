// Copyright (c) 2026 WSO2 LLC. (https://www.wso2.com).
//
// WSO2 LLC. licenses this file to you under the Apache License,
// Version 2.0 (the "License"); you may not use this file except
// in compliance with the License.
// You may obtain a copy of the License at
//
// http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing,
// software distributed under the License is distributed on an
// "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY
// KIND, either express or implied.  See the License for the
// specific language governing permissions and limitations
// under the License.

import { useState } from "react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, LabelList, Legend, ResponsiveContainer, Tooltip as ChartTooltip, XAxis, YAxis } from "recharts";
import {
  Box,
  Button,
  Chip,
  CircularProgress,
  Collapse,
  LinearProgress,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tooltip,
  Typography,
} from "@wso2/oxygen-ui";
import { ChevronDown, Mail } from "@wso2/oxygen-ui-icons-react";
import ErrorNotice from "@components/error-notice/ErrorNotice";
import { CHART_ENTITY_SERIES, CHART_SERIES_1, chartChrome, seriesColor } from "@components/charts/chartPalette";
import { useLiveScheme } from "@components/charts/useLiveScheme";
import { Section } from "../dashboard/DashboardParts";
import { isacErrorMessage } from "../lib/isacError";
import { alertEmail, byRisk, gmailDraftUrl, monthLabel, relativeDate, shortProduct, type AlertCategory, type Risk } from "./intelFormat";
import type { CompetitiveAlert } from "./intelTypes";
import { useCompetitiveAlerts, useCompetitiveTrends } from "./useIntel";

const RISK: Record<Risk["level"], { label: string; color: "error" | "warning" | "default" }> = {
  high: { label: "High risk", color: "error" },
  medium: { label: "Medium", color: "warning" },
  low: { label: "Low", color: "default" },
};
const STAGE_COLOR: Record<string, "error" | "warning" | "info"> = { decision: "error", consideration: "warning", awareness: "info" };
const UNKNOWN_SHOWN = 50;

const GROUPS: { category: AlertCategory; title: string; subtitle: string; empty: string }[] = [
  {
    category: "churn",
    title: "Customer churn risk",
    subtitle: "Existing customers browsing competitors: the most urgent.",
    empty: "No customers are evaluating competitors.",
  },
  {
    category: "prospect",
    title: "Prospects evaluating competitors",
    subtitle: "Active prospects comparing WSO2 with alternatives.",
    empty: "No prospects are evaluating competitors.",
  },
  {
    category: "winback",
    title: "Win-back opportunities",
    subtitle: "Lost accounts back in market.",
    empty: "No lost accounts are back in market.",
  },
];

const inGroup = (a: CompetitiveAlert, c: AlertCategory) => (c === "churn" ? a.is_customer : c === "prospect" ? a.is_prospect : a.is_lost);

export default function CompetitiveIntel({ days, product }: { days: number; product: string }) {
  const alerts = useCompetitiveAlerts(days, product);
  const trends = useCompetitiveTrends(days, product);
  const [showUnknown, setShowUnknown] = useState(false);

  if (alerts.isPending) return <CircularProgress size={22} />;
  if (alerts.isError && !alerts.data) {
    return (
      <ErrorNotice onRetry={() => void alerts.refetch()} retrying={alerts.isFetching}>
        Couldn't load the competitive alerts. {isacErrorMessage(alerts.error)}
      </ErrorNotice>
    );
  }

  const d = alerts.data;
  const list = d.alerts;
  const unknown = list.filter((a) => !a.is_customer && !a.is_prospect && !a.is_lost);
  const maxIntensity = Math.max(1, ...list.map((a) => a.activity_intensity));
  const alsoWso2 = list.filter((a) => a.also_viewing_wso2).length;
  const vs = trends.data?.competitor_vs_wso2;
  const wso2Pct = vs && vs.total > 0 ? Math.round((vs.both_viewing / vs.total) * 100) : null;
  const pageUrl = `${window.location.origin}${window.location.pathname}`;

  return (
    <Stack spacing={2} sx={{ opacity: alerts.isPlaceholderData || trends.isPlaceholderData ? 0.6 : 1 }}>
      <Paper variant="outlined" sx={{ p: 1.5, display: "flex", flexWrap: "wrap", gap: 3, alignItems: "baseline" }}>
        <Typography variant="caption" color="text.secondary">
          Last {days} days
        </Typography>
        <Figure value={d.total_companies} label="evaluating" sub={alsoWso2 > 0 ? `${alsoWso2} also viewing WSO2` : undefined} />
        <Figure value={d.customer_count} label="churn risk" color="error.main" />
        <Figure value={d.prospect_count} label="prospects" color="warning.main" />
        <Figure value={d.lost_count} label="win-back" color="secondary.main" />
        {wso2Pct !== null && vs && (
          <Figure
            value={`${wso2Pct}%`}
            label="still viewing WSO2"
            color="success.main"
            sub={`${vs.both_viewing.toLocaleString()} comparing / ${vs.competitor_only.toLocaleString()} competitor-only`}
          />
        )}
      </Paper>

      {GROUPS.map((g) => {
        const group = list.filter((a) => inGroup(a, g.category));
        return (
          <Section
            key={g.category}
            title={`${g.title} (${group.length})`}
            action={
              group.length > 0 ? (
                <Tooltip title="Opens a Gmail draft with these alerts; nothing is sent until you send it." describeChild>
                  <Button
                    size="small"
                    startIcon={<Mail size={14} />}
                    component="a"
                    // While the previous window's alerts are still shown, a draft would mislabel them.
                    disabled={alerts.isPlaceholderData}
                    href={
                      alerts.isPlaceholderData
                        ? undefined
                        : (() => {
                            const e = alertEmail(group, days, g.category, pageUrl);
                            return gmailDraftUrl(e.subject, e.body);
                          })()
                    }
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Draft alert email
                  </Button>
                </Tooltip>
              ) : undefined
            }
          >
            <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
              {g.subtitle}
            </Typography>
            {group.length === 0 ? (
              <Typography variant="body2" color="text.secondary">
                {g.empty}
              </Typography>
            ) : (
              <Box sx={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))", gap: 1 }}>
                {byRisk(group).map(({ alert, risk }) => (
                  <AlertCard key={`${alert.company}-${alert.product}`} alert={alert} risk={risk} maxIntensity={maxIntensity} />
                ))}
              </Box>
            )}
          </Section>
        );
      })}

      {unknown.length > 0 && (
        <Paper variant="outlined" sx={{ p: 2 }}>
          <Button size="small" onClick={() => setShowUnknown((v) => !v)} aria-expanded={showUnknown} startIcon={<ChevronDown size={16} style={{ transform: showUnknown ? "rotate(180deg)" : undefined }} />}>
            {unknown.length} other companies, not in Salesforce
          </Button>
          <Collapse in={showUnknown}>
            <TableContainer sx={{ mt: 1 }}>
              <Table size="small" aria-label="Other companies evaluating competitors">
                <TableHead>
                  <TableRow>
                    {["Company", "Product", "Views", "Signals", "Stage", "WSO2", "Last seen"].map((h) => (
                      <TableCell key={h} sx={{ fontWeight: 600 }}>
                        {h}
                      </TableCell>
                    ))}
                  </TableRow>
                </TableHead>
                <TableBody>
                  {unknown.slice(0, UNKNOWN_SHOWN).map((a, i) => (
                    <TableRow key={i}>
                      <TableCell>{a.company}</TableCell>
                      <TableCell>{shortProduct(a.product)}</TableCell>
                      <TableCell>{a.compare_views + a.competitor_views}</TableCell>
                      <TableCell>{a.signals}</TableCell>
                      <TableCell>{a.stage ?? "—"}</TableCell>
                      <TableCell>{a.also_viewing_wso2 ? "Yes" : "—"}</TableCell>
                      <TableCell>{relativeDate(a.last_seen)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
            {unknown.length > UNKNOWN_SHOWN && (
              <Typography variant="caption" color="text.secondary">
                Showing {UNKNOWN_SHOWN} of {unknown.length}.
              </Typography>
            )}
          </Collapse>
        </Paper>
      )}

      <Landscape alerts={list} trends={trends} />
    </Stack>
  );
}

function Figure({ value, label, sub, color }: { value: number | string; label: string; sub?: string; color?: string }) {
  return (
    <Box>
      <Typography variant="h6" component="span" sx={{ color, mr: 0.5 }}>
        {typeof value === "number" ? value.toLocaleString() : value}
      </Typography>
      <Typography variant="body2" component="span" color="text.secondary">
        {label}
      </Typography>
      {sub && (
        <Typography variant="caption" color="text.secondary" component="div">
          {sub}
        </Typography>
      )}
    </Box>
  );
}

function AlertCard({ alert: a, risk, maxIntensity }: { alert: CompetitiveAlert; risk: Risk; maxIntensity: number }) {
  const views = a.compare_views + a.competitor_views;
  const r = RISK[risk.level];
  return (
    <Paper variant="outlined" sx={{ p: 1.5, borderLeft: 3, borderLeftColor: r.color === "default" ? "divider" : `${r.color}.main` }}>
      <Box sx={{ display: "flex", justifyContent: "space-between", gap: 1, mb: 0.75 }}>
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="body2" sx={{ fontWeight: 600 }} noWrap>
            {a.company}
          </Typography>
          {a.domain && (
            <Typography variant="caption" color="text.secondary" noWrap component="div">
              {a.domain}
            </Typography>
          )}
        </Box>
        <Tooltip title={risk.reasons.join(" · ") || "Little activity"} describeChild>
          <Chip size="small" variant="outlined" color={r.color} label={r.label} />
        </Tooltip>
      </Box>
      <Box sx={{ display: "flex", gap: 0.5, flexWrap: "wrap", mb: 0.75 }}>
        {a.stage && <Chip size="small" variant="outlined" color={STAGE_COLOR[a.stage] ?? "default"} label={a.stage} />}
        <Chip size="small" variant="outlined" label={`${views} views`} />
        {a.signals > 0 && <Chip size="small" variant="outlined" label={`${a.signals} signals`} />}
        {a.also_viewing_wso2 ? (
          <Chip size="small" variant="outlined" color="success" label="Viewing WSO2" />
        ) : views >= 2 ? (
          <Chip size="small" variant="outlined" color="error" label="Not viewing WSO2" />
        ) : null}
      </Box>
      <Box sx={{ display: "flex", justifyContent: "space-between", mb: 0.25 }}>
        <Typography variant="caption" color="text.secondary">
          {shortProduct(a.product)}
        </Typography>
        <Typography variant="caption" color="text.secondary">
          intensity {a.activity_intensity}
        </Typography>
      </Box>
      <LinearProgress
        variant="determinate"
        color={r.color === "default" ? "inherit" : r.color}
        value={Math.max(3, Math.min(100, (a.activity_intensity / maxIntensity) * 100))}
        sx={{ height: 4, borderRadius: 2, mb: 0.75 }}
        aria-label={`Activity intensity ${a.activity_intensity}`}
      />
      <Box sx={{ display: "flex", justifyContent: "space-between" }}>
        <Typography variant="caption" color="text.secondary">
          {a.sf_owner ? `Owner: ${a.sf_owner}` : "No owner"}
        </Typography>
        <Typography variant="caption" color="text.secondary">
          {relativeDate(a.last_seen)}
        </Typography>
      </Box>
    </Paper>
  );
}

function Landscape({ alerts, trends }: { alerts: CompetitiveAlert[]; trends: ReturnType<typeof useCompetitiveTrends> }) {
  const mode = useLiveScheme();
  const chrome = chartChrome(mode);
  const red = seriesColor(CHART_ENTITY_SERIES[3], mode);
  const orange = seriesColor(CHART_ENTITY_SERIES[4], mode);
  const green = seriesColor(CHART_ENTITY_SERIES[0], mode);
  const blue = seriesColor(CHART_SERIES_1, mode);
  const stages = Object.entries(
    alerts.reduce<Record<string, number>>((acc, a) => (a.stage ? { ...acc, [a.stage]: (acc[a.stage] ?? 0) + 1 } : acc), {}),
  ).sort((x, y) => y[1] - x[1]);
  const maxStage = Math.max(1, ...stages.map(([, n]) => n));
  const top = [...alerts].sort((x, y) => y.activity_intensity - x.activity_intensity).slice(0, 8);
  const axis = { tick: { fill: chrome.tick, fontSize: 11 }, stroke: chrome.line };
  // Each bar's value written past its end, as ISAC does, not only on hover.
  const barValue = { position: "right" as const, fill: chrome.tick, fontSize: 11, formatter: (v: unknown) => (typeof v === "number" && v ? v.toLocaleString() : "") };

  return (
    <Stack spacing={2}>
      <Typography variant="overline" color="text.secondary">
        Landscape
      </Typography>
      {trends.isError && !trends.data && (
        <ErrorNotice onRetry={() => void trends.refetch()} retrying={trends.isFetching}>
          Couldn't load the trends. {isacErrorMessage(trends.error)}
        </ErrorNotice>
      )}
      <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", md: "1fr 1fr" }, gap: 2 }}>
        <Section title="Pressure by product">
          {!trends.data?.by_product.length ? (
            <Typography variant="body2" color="text.secondary">
              No product data.
            </Typography>
          ) : (
            <ResponsiveContainer width="100%" height={trends.data.by_product.length * 52 + 40}>
              <BarChart
                data={trends.data.by_product.map((p) => ({
                  ...p,
                  name: shortProduct(p.product).replace(" Platform", ""),
                  total: p.comparison_views + p.competitor_views,
                  // Recharts drops a zero-width bar and its label, so with no competitor views the total goes on the comparison bar.
                  comparisonTotal: p.competitor_views ? 0 : p.comparison_views,
                }))}
                layout="vertical"
                margin={{ right: 50 }}
              >
                <CartesianGrid stroke={chrome.line} horizontal={false} />
                <XAxis type="number" {...axis} />
                <YAxis type="category" dataKey="name" width={90} {...axis} />
                <ChartTooltip />
                <Legend />
                <Bar dataKey="comparison_views" stackId="a" fill={orange} name="Comparison views">
                  <LabelList dataKey="comparisonTotal" {...barValue} />
                </Bar>
                <Bar dataKey="competitor_views" stackId="a" fill={red} name="Competitor views">
                  {/* The whole bar's length, as ISAC writes it. */}
                  <LabelList dataKey="total" {...barValue} />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          )}
        </Section>
        <Section title="Buying stage">
          {stages.length === 0 ? (
            <Typography variant="body2" color="text.secondary">
              No stage data.
            </Typography>
          ) : (
            stages.map(([stage, n]) => (
              <Box key={stage} sx={{ mb: 1.25 }}>
                <Box sx={{ display: "flex", justifyContent: "space-between" }}>
                  <Typography variant="body2" sx={{ textTransform: "capitalize" }}>
                    {stage}
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    {n}
                  </Typography>
                </Box>
                <LinearProgress
                  variant="determinate"
                  color={STAGE_COLOR[stage] ?? "inherit"}
                  value={(n / maxStage) * 100}
                  sx={{ height: 6, borderRadius: 3 }}
                  aria-label={`${stage}: ${n}`}
                />
              </Box>
            ))
          )}
        </Section>
        <Section title="Competitor activity over time">
          {!trends.data?.monthly_trend.length ? (
            <Typography variant="body2" color="text.secondary">
              No trend data.
            </Typography>
          ) : (
            <ResponsiveContainer width="100%" height={220}>
              <AreaChart
                data={trends.data.monthly_trend.map((m) => ({ ...m, label: monthLabel(m.month), total: m.competitor_views + m.comparison_views }))}
              >
                <CartesianGrid stroke={chrome.line} vertical={false} />
                <XAxis dataKey="label" {...axis} />
                <YAxis {...axis} />
                <ChartTooltip />
                <Legend />
                <Area type="monotone" dataKey="total" name="Competitor activity" stroke={red} fill={red} fillOpacity={0.12} strokeWidth={2} />
                <Area type="monotone" dataKey="wso2_also_count" name="Also viewing WSO2" stroke={green} fill={green} fillOpacity={0.1} strokeWidth={2} />
                <Area type="monotone" dataKey="companies" name="Companies" stroke={blue} fill="none" strokeDasharray="4 3" />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </Section>
        <Section title="Most active companies">
          {top.length === 0 ? (
            <Typography variant="body2" color="text.secondary">
              No activity.
            </Typography>
          ) : (
            <ResponsiveContainer width="100%" height={top.length * 30 + 20}>
              <BarChart
                data={top.map((a) => ({ name: a.company.length > 22 ? `${a.company.slice(0, 20)}…` : a.company, intensity: a.activity_intensity }))}
                layout="vertical"
                margin={{ right: 40 }}
              >
                <XAxis type="number" hide />
                <YAxis type="category" dataKey="name" width={150} {...axis} />
                <ChartTooltip />
                <Bar dataKey="intensity" name="Intensity" fill={red}>
                  <LabelList dataKey="intensity" {...barValue} />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          )}
        </Section>
      </Box>
    </Stack>
  );
}
