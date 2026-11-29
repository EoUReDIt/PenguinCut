// 제안 0002: 설정 > AI > "AI 백엔드" 블록.
// 호스팅 게이트웨이·분석 대기열을 켜고 끄고, URL을 바꾸고, 연결을 시험한다.
// 값은 endpointConfig(localStorage 오버라이드)에 저장되며 새로고침 없이 다음 분석부터 반영된다.
import { useState } from 'react';
import { useI18n } from '../../i18n/index.tsx';
import {
  describeGatewayUrl,
  getAnalyzerQueueUrl,
  getDefaultAnalyzerQueueUrl,
  getDefaultGatewayUrl,
  getEndpointOverrides,
  getGatewayUrl,
  isAnalyzerQueueEnabled,
  isHostedGatewayEnabled,
  setEndpointOverrides,
  testGatewayUrl,
} from '../../services/endpointConfig.ts';

type TestState = { status: 'idle' | 'testing' | 'ok' | 'fail'; detail?: string };

export const AiBackendSettings = ({ onChange }: { onChange?: () => void }) => {
  const { ui } = useI18n();
  const [hostedOn, setHostedOn] = useState<boolean>(isHostedGatewayEnabled);
  const [queueOn, setQueueOn] = useState<boolean>(isAnalyzerQueueEnabled);
  const [gatewayUrl, setGatewayUrl] = useState<string>(() => getEndpointOverrides().gatewayUrl ?? '');
  const [queueUrl, setQueueUrl] = useState<string>(() => getEndpointOverrides().analyzerQueueUrl ?? '');
  const [test, setTest] = useState<TestState>({ status: 'idle' });

  const refresh = () => {
    setHostedOn(isHostedGatewayEnabled());
    setQueueOn(isAnalyzerQueueEnabled());
    onChange?.();
  };

  const toggleHosted = () => {
    setEndpointOverrides({ hostedGatewayEnabled: !hostedOn });
    refresh();
  };
  const toggleQueue = () => {
    setEndpointOverrides({ analyzerQueueEnabled: !queueOn });
    refresh();
  };
  // 빈 값이면 오버라이드를 지워 빌드 기본값으로 돌아간다.
  const commitGatewayUrl = () => {
    setEndpointOverrides({ gatewayUrl: gatewayUrl.trim() ? gatewayUrl : undefined });
    setTest({ status: 'idle' });
    refresh();
  };
  const commitQueueUrl = () => {
    setEndpointOverrides({ analyzerQueueUrl: queueUrl.trim() ? queueUrl : undefined });
    refresh();
  };

  const runTest = async () => {
    commitGatewayUrl();
    setTest({ status: 'testing' });
    const result = await testGatewayUrl(getGatewayUrl());
    setTest(
      result.ok
        ? { status: 'ok', detail: result.status ? `HTTP ${result.status}` : undefined }
        : { status: 'fail', detail: result.error ?? (result.status ? `HTTP ${result.status}` : undefined) }
    );
  };

  const route = !hostedOn
    ? ui('지금 경로: 로컬 규칙(네트워크 없음)')
    : queueOn
      ? ui('지금 경로: 분석 대기열 → 게이트웨이 {url}', { url: describeGatewayUrl() })
      : ui('지금 경로: 게이트웨이 {url}', { url: describeGatewayUrl() });

  return (
    <>
      <div className="sv2-settings-row">
        <div className="sv2-settings-row-text">
          <strong>{ui('호스팅 AI 게이트웨이')}</strong>
          <span>{ui('끄면 프레임을 외부로 보내지 않고 로컬 규칙으로 컷을 고릅니다.')}</span>
        </div>
        <button
          type="button"
          className="sv2-switch"
          data-on={hostedOn}
          aria-label={ui('호스팅 AI 게이트웨이')}
          onClick={toggleHosted}
        />
      </div>

      {hostedOn && (
        <>
          <div className="sv2-settings-row">
            <div className="sv2-settings-row-text">
              <strong>{ui('게이트웨이 주소')}</strong>
              <span>{ui('비우면 기본값: {url}', { url: describeGatewayUrl(getDefaultGatewayUrl()) })}</span>
            </div>
            <div className="sv2-settings-chips">
              <input
                type="url"
                className="sv2-input"
                placeholder="https://gateway.example.com"
                value={gatewayUrl}
                onChange={(e) => setGatewayUrl(e.target.value)}
                onBlur={commitGatewayUrl}
                aria-label={ui('게이트웨이 주소')}
              />
              <button
                type="button"
                className="sv2-settings-chip"
                onClick={() => void runTest()}
                disabled={test.status === 'testing'}
              >
                {test.status === 'testing' ? ui('확인 중...') : ui('연결 테스트')}
              </button>
            </div>
          </div>
          {test.status === 'ok' || test.status === 'fail' ? (
            <p className="sv2-settings-row-text" role="status">
              <span>
                {test.status === 'ok' ? ui('✅ 연결됨') : ui('⚠️ 연결 실패')}
                {test.detail ? ` (${test.detail})` : ''}
              </span>
            </p>
          ) : null}

          <div className="sv2-settings-row">
            <div className="sv2-settings-row-text">
              <strong>{ui('분석 대기열')}</strong>
              <span>{ui('여러 사람이 동시에 쓸 때 순서대로 분석합니다.')}</span>
            </div>
            <button
              type="button"
              className="sv2-switch"
              data-on={queueOn}
              aria-label={ui('분석 대기열')}
              onClick={toggleQueue}
            />
          </div>

          {queueOn && (
            <div className="sv2-settings-row">
              <div className="sv2-settings-row-text">
                <strong>{ui('대기열 주소')}</strong>
                <span>{ui('비우면 기본값: {url}', { url: getDefaultAnalyzerQueueUrl() })}</span>
              </div>
              <input
                type="url"
                className="sv2-input"
                placeholder={getAnalyzerQueueUrl()}
                value={queueUrl}
                onChange={(e) => setQueueUrl(e.target.value)}
                onBlur={commitQueueUrl}
                aria-label={ui('대기열 주소')}
              />
            </div>
          )}
        </>
      )}

      <p className="sv2-settings-row-text" role="note">
        <span>{route}</span>
        {!hostedOn && (
          <span>{ui('AI 분석을 쓰려면 다시 켜거나, 로컬 모델(Ollama) 또는 내 API 키 직접 연결을 설정하세요.')}</span>
        )}
      </p>
    </>
  );
};
