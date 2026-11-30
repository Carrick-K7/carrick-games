/**
 * Nightly corridor-audit summary.
 *
 * Runs after the full audit (also when an earlier step failed) and turns the fresh
 * report into an at-a-glance result:
 *
 *  - `$GITHUB_STEP_SUMMARY` gets a table of all approved thresholds with the measured
 *    value and, for a regression, exactly how far it overshot (❌ 超 5 个);
 *  - every failing item is also emitted as a `::error::` annotation, so the run page
 *    shows it without opening the job log;
 *  - `$RUNNER_TEMP/map-audit-failure.txt` gets a one-line digest that the workflow
 *    puts into the title of the red alert run.
 *
 * It never fails the job by itself: the audit and the threshold gate already decide
 * pass/fail. This file only makes a failure readable.
 */
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { evaluateThresholds } from './map-audit-thresholds.mjs';

const APP = resolve(import.meta.dirname, '..');
const DOCS = resolve(APP, '../../docs/bus-map-audit');
const version = JSON.parse(readFileSync(resolve(APP, 'package.json'), 'utf8')).version;
const thresholds = JSON.parse(readFileSync(resolve(DOCS, 'audit-thresholds.json'), 'utf8'));
const reportName = process.env.MAP_AUDIT_REPORT ?? `audit-${version}.json`;
const reportPath = resolve(DOCS, reportName);
const summaryPath = process.env.GITHUB_STEP_SUMMARY;
// Kept next to the committed docs so the run artifact carries it to the dispatch job.
const failurePath = resolve(DOCS, 'nightly-failure.txt');

const ITEMS = {
  coverageMin: { label: '表面覆盖率', format: 'percent' },
  visibleCoverageMin: { label: '可见覆盖率', format: 'percent' },
  phantomAreaMaxM2: { label: '严格凭空造路', format: 'area' },
  syntheticFootprintMaxM2: { label: '已登记补线 footprint', format: 'area' },
  widthDeviationCountMax: { label: '宽度偏差 >20%', format: 'count', unit: '条' },
  sectionGapMax: { label: '缝隙 >0.1 m', format: 'count', unit: '个' },
  sectionStepMax: { label: '高差 >1 cm', format: 'count', unit: '个' },
  isolatedSidewalkMax: { label: '孤立人行道', format: 'count', unit: '个' },
  isolatedAsphaltMax: { label: '孤立沥青（白名单）', format: 'count', unit: '处' },
  buildingAboveGroundMaxM2: { label: '地上建筑压路', format: 'area' },
  buildingUndergroundMaxM2: { label: '地下建筑压路', format: 'area' },
  routeBuildingUndergroundMaxM2: { label: '线路上的地下建筑压路', format: 'area' },
  junctionFewerThanThreeMax: { label: '路口接入 <3 且非断头', format: 'count', unit: '个' },
};

function format(value, item) {
  if (value === undefined || value === null) return '—';
  if (item.format === 'percent') return `${(value * 100).toFixed(2)}%`;
  if (item.format === 'area') return `${value.toFixed(1)} ㎡`;
  return `${value} ${item.unit ?? ''}`.trim();
}

const lines = [];
const write = line => { lines.push(line); console.log(line); };

if (!existsSync(reportPath)) {
  const message = `没有找到本次生成的审计报告 ${reportName}（审计步骤可能在写出报告前就失败了）`;
  write('## ❌ 夜间全量走廊审计：没有报告');
  write('');
  write(message);
  console.log(`::error title=夜间审计失败::${message}`);
  writeFileSync(failurePath, '审计未完成（没有生成报告）');
} else {
  const document = JSON.parse(readFileSync(reportPath, 'utf8'));
  const results = evaluateThresholds(document, thresholds.values);
  const failures = results.filter(result => result.broken);
  write(`## ${failures.length ? '❌' : '✅'} 夜间全量走廊审计 · ${document.version} · ${document.totals.samples.toLocaleString('en-US')} 点`);
  write('');
  write('| 项 | 限值 | 实测 | 结果 |');
  write('|---|---:|---:|---|');
  for (const result of results) {
    const item = ITEMS[result.key] ?? { label: result.key, format: 'count' };
    const verdict = result.missing
      ? '❌ 报告里缺这一项'
      : result.broken
        ? `❌ 超 ${format(result.min ? result.limit - result.actual : result.actual - result.limit, item)}`
        : '✅ 过';
    write(`| ${item.label} | ${format(result.limit, item)} | ${format(result.actual, item)} | ${verdict} |`);
  }
  for (const result of failures) {
    const item = ITEMS[result.key] ?? { label: result.key, format: 'count' };
    const gap = result.missing ? null : (result.min ? result.limit - result.actual : result.actual - result.limit);
    const detail = result.missing
      ? `${item.label} 在报告里缺项`
      : `${item.label} 实测 ${format(result.actual, item)}，限值 ${format(result.limit, item)}，超 ${format(gap, item)}`;
    console.log(`::error title=夜间审计超阈值::${detail}`);
  }
  if (failures.length) {
    const digest = failures.map(result => {
      const item = ITEMS[result.key] ?? { label: result.key, format: 'count' };
      return `${item.label} ${format(result.actual, item)}（限 ${format(result.limit, item)}）`;
    });
    write('');
    write(`**需要人处理**：${failures.length} 项超阈值。`);
    writeFileSync(failurePath, `${failures.length} 项超阈值：${digest.join('；')}`);
  } else {
    write('');
    write(`全部 ${results.length} 项阈值通过。`);
    writeFileSync(failurePath, '全部通过');
  }
}

if (summaryPath) appendFileSync(summaryPath, `${lines.join('\n')}\n`);
