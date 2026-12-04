import { useState } from 'react';
import {
  markCostumeGroupMatch,
  recordCostumeGroupIssue,
  type CostumeReviewGroup,
} from '../core/costume-review-groups.ts';
import { costumeAcceptanceIssues, type CostumeReviewInput } from '../core/costume-runs.ts';

type Verdict = 'accepted' | 'rejected' | 'preview';

/** 앞뒤 한 면을 한 줄로 검수하고, 차이가 있을 때만 세부 기준을 고릅니다. */
export function CostumeQuickReview({
  groups,
  review,
  dirty,
  busy,
  hasSavedReview,
  verdict,
  verdictReason,
  onReviewChange,
  onSaveReview,
  onVerdictChange,
  onVerdictReasonChange,
  onSaveVerdict,
}: {
  groups: CostumeReviewGroup[];
  review: CostumeReviewInput;
  dirty: boolean;
  busy: boolean;
  hasSavedReview: boolean;
  verdict: Verdict;
  verdictReason: string;
  onReviewChange: (next: CostumeReviewInput) => void;
  onSaveReview: () => void;
  onVerdictChange: (next: Verdict) => void;
  onVerdictReasonChange: (next: string) => void;
  onSaveVerdict: () => void;
}) {
  const [issueGroupId, setIssueGroupId] = useState<string | null>(null);
  const [issueTargetId, setIssueTargetId] = useState('');
  const [issueInput, setIssueInput] = useState<'present' | 'missing'>('present');
  const [issueVerdict, setIssueVerdict] = useState<'mismatch' | 'unverifiable'>('mismatch');
  const [issueText, setIssueText] = useState('');
  const targets = groups.flatMap((group) => group.targets);
  const matchedGroups = groups.filter((group) =>
    group.targets.every((target) =>
      review.items.some(
        (item) => item.id === target.id && item.input === 'present' && item.verdict === 'match',
      ),
    ),
  ).length;
  const canAccept = costumeAcceptanceIssues(targets, review).length === 0;

  return (
    <section className="costume-quick-review" aria-label="간단 검수">
      <div className="costume-quick-head">
        <div>
          <h4>앞뒤를 하나씩 확인하세요</h4>
          <p>원본, 보낸 요청문, 결과를 함께 보고 각 줄을 판정하세요.</p>
        </div>
        <strong>
          {matchedGroups}/{groups.length}줄 일치
        </strong>
      </div>
      <div className="costume-quick-list">
        {groups.map((group) => {
          const items = group.targets.map((target) =>
            review.items.find((item) => item.id === target.id),
          );
          const matched = items.every(
            (item) => item?.input === 'present' && item.verdict === 'match',
          );
          const hasIssue = items.some(
            (item) => item && (item.input === 'missing' || item.verdict !== 'match'),
          );
          return (
            <div className="costume-quick-row" key={group.id}>
              <div className="costume-quick-row-main">
                <span>{group.label}</span>
                <small>{matched ? '일치' : hasIssue ? '차이 기록됨' : '미확인'}</small>
              </div>
              <div className="costume-quick-actions">
                <button
                  type="button"
                  disabled={busy}
                  aria-label={`${group.label} 입력과 그림 모두 일치`}
                  onClick={() => onReviewChange(markCostumeGroupMatch(review, group))}
                >
                  일치
                </button>
                <button
                  type="button"
                  disabled={busy}
                  aria-label={`${group.label} 차이 기록`}
                  onClick={() => {
                    setIssueGroupId(issueGroupId === group.id ? null : group.id);
                    setIssueTargetId(group.targets[0].id);
                    setIssueText('');
                  }}
                >
                  차이
                </button>
              </div>
              {issueGroupId === group.id && (
                <div className="costume-quick-issue">
                  {group.targets.length > 1 && (
                    <label>
                      차이가 난 기준
                      <select
                        value={issueTargetId}
                        onChange={(event) => setIssueTargetId(event.target.value)}
                      >
                        {group.targets.map((target) => (
                          <option value={target.id} key={target.id}>
                            {target.id.endsWith(':structure')
                              ? '구조·수량·위치'
                              : target.id.endsWith(':detail')
                                ? '색·재질·장식'
                                : '관찰·추정 구분'}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  <label>
                    문제 종류
                    <select
                      value={issueInput === 'missing' ? 'missing' : issueVerdict}
                      onChange={(event) => {
                        const value = event.target.value;
                        setIssueInput(value === 'missing' ? 'missing' : 'present');
                        if (value !== 'missing')
                          setIssueVerdict(value as 'mismatch' | 'unverifiable');
                      }}
                    >
                      <option value="mismatch">결과가 원본과 다름</option>
                      <option value="unverifiable">결과에서 확인할 수 없음</option>
                      <option value="missing">보낸 입력에서 빠짐</option>
                    </select>
                  </label>
                  <label className="costume-quick-note">
                    무엇이 다른가요?
                    <textarea
                      value={issueText}
                      onChange={(event) => setIssueText(event.target.value)}
                      placeholder="예: 치마 앞면의 겹친 천 조각이 균일한 주름으로 바뀜"
                    />
                  </label>
                  <button
                    type="button"
                    disabled={!issueText.trim() || busy}
                    onClick={() => {
                      const target = group.targets.find((item) => item.id === issueTargetId);
                      if (!target) return;
                      onReviewChange(
                        recordCostumeGroupIssue(
                          review,
                          target,
                          group.label,
                          issueText.trim(),
                          issueInput,
                          issueVerdict,
                        ),
                      );
                      setIssueGroupId(null);
                    }}
                  >
                    차이 추가
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
      <div className="costume-quick-footer">
        <button
          type="button"
          disabled={!review.items.length || !dirty || busy}
          onClick={onSaveReview}
        >
          검수 저장
        </button>
        <span>
          {dirty
            ? '판정하기 전에 검수를 저장하세요.'
            : hasSavedReview
              ? '검수가 저장됐습니다.'
              : '확인한 줄부터 기록하세요.'}
        </span>
      </div>
      {hasSavedReview && (
        <fieldset className="costume-quick-decision" disabled={dirty || busy}>
          <legend>이 결과를 어떻게 할까요?</legend>
          <label>
            판정
            <select
              value={verdict}
              onChange={(event) => onVerdictChange(event.target.value as Verdict)}
            >
              <option value="preview">결과만 보관</option>
              <option value="rejected">다시 만들기</option>
              <option value="accepted" disabled={!canAccept}>
                기준 자료로 사용{!canAccept ? ' · 모든 줄 확인 후 가능' : ''}
              </option>
            </select>
          </label>
          <label>
            이유
            <textarea
              value={verdictReason}
              onChange={(event) => onVerdictReasonChange(event.target.value)}
              placeholder="판정 이유를 적으세요"
            />
          </label>
          <button type="button" disabled={!verdictReason.trim()} onClick={onSaveVerdict}>
            판정 저장
          </button>
        </fieldset>
      )}
    </section>
  );
}
