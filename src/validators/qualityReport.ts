import type { DataQualityIssue, DataQualityReport } from '@/types/dataset';

export const MAX_QUALITY_ISSUES = 500;

/**
 * Bounded accumulator for DataQualityIssue entries.
 * Tracks exact total/error/warning counts even when issue storage is capped
 * so large dirty files never exhaust browser tab memory.
 */
export class DataQualityCollector {
  private readonly items: DataQualityIssue[] = [];
  private totalIssueCount = 0;
  private errorCount = 0;
  private warningCount = 0;
  private truncated = false;
  private readonly maxIssues: number;

  constructor(maxIssues: number = MAX_QUALITY_ISSUES) {
    this.maxIssues = Math.max(1, maxIssues);
  }

  public add(issue: DataQualityIssue): void {
    this.totalIssueCount += 1;
    if (issue.severity === 'error') {
      this.errorCount += 1;
    } else {
      this.warningCount += 1;
    }

    if (this.items.length < this.maxIssues) {
      this.items.push(issue);
    } else {
      this.truncated = true;
    }
  }

  public addMany(issues: readonly DataQualityIssue[]): void {
    for (let i = 0; i < issues.length; i += 1) {
      const issue = issues[i];
      if (issue) {
        this.add(issue);
      }
    }
  }

  public build(): DataQualityReport {
    return {
      issues: this.items.slice(),
      totalIssueCount: this.totalIssueCount,
      errorCount: this.errorCount,
      warningCount: this.warningCount,
      truncated: this.truncated,
    };
  }
}

export function buildEmptyQualityReport(): DataQualityReport {
  return {
    issues: [],
    totalIssueCount: 0,
    errorCount: 0,
    warningCount: 0,
    truncated: false,
  };
}
