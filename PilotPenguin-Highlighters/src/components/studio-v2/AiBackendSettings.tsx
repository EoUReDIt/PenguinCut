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
import {
  DEFAULT_LOCAL_AI_BASE_URL,
  SAME_ORIGIN_OLLAMA_BASE_URL,
  getStoredLocalAiConfig,
  isLocalAiActive,
  RECOMMENDED_LOCAL_VISION_MODELS,
  setStoredLocalAiConfig,
  testLocalAi,
  type LocalImageDetail,
  type LocalModelInfo,
} from '../../services/localAiClient.ts';
import { getStoredUserApiKeyConfig, setStoredAiProviderMode } from '../../services/userApiKeyService.ts';

type TestState = { status: 'idle' | 'testing' | 'ok' | 'fail'; detail?: string };

export const AiBackendSettings = ({ onChange }: { onChange?: () => void }) => {
  const { ui } = useI18n();
  const [hostedOn, setHostedOn] = useState<boolean>(isHostedGatewayEnabled);
  const [queueOn, setQueueOn] = useState<boolean>(isAnalyzerQueueEnabled);
  const [gatewayUrl, setGatewayUrl] = useState<string>(() => getEndpointOverrides().gatewayUrl ?? '');
  const [queueUrl, setQueueUrl] = useState<string>(() => getEndpointOverrides().analyzerQueueUrl ?? '');
  const [test, setTest] = useState<TestState>({ status: 'idle' });
  // 제안 0001: 로컬 Ollama
  const [localOn, setLocalOn] = useState<boolean>(isLocalAiActive);
  const [localCfg, setLocalCfg] = useState(getStoredLocalAiConfig);
  const [localUrl, setLocalUrl] = useState<string>(() => getStoredLocalAiConfig().baseUrl);
  const [localModels, setLocalModels] = useState<LocalModelInfo[]>([]);
  const [localTest, setLocalTest] = useState<TestState>({ status: 'idle' });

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

  const toggleLocal = () => {
    // 끌 때는 저장된 키가 있으면 내 키(BYOK), 없으면 게이트웨이로 돌아간다
    setStoredAiProviderMode(localOn ? (getStoredUserApiKeyConfig()?.apiKey?.trim() ? 'byok' : 'gateway') : 'local');
    setLocalOn(!localOn);
    onChange?.();
  };
  const updateLocal = (patch: Parameters<typeof setStoredLocalAiConfig>[0]) => {
    setLocalCfg(setStoredLocalAiConfig(patch));
    onChange?.();
  };
  const runLocalTest = async (overrideUrl?: string) => {
    const cfg = setStoredLocalAiConfig({ baseUrl: overrideUrl ?? localUrl });
    setLocalCfg(cfg);
    setLocalUrl(cfg.baseUrl);
    setLocalTest({ status: 'testing' });
    const result = await testLocalAi(cfg.baseUrl);
    if (!result.ok) {
      setLocalModels([]);
      setLocalTest({ status: 'fail', detail: result.error });
      return;
    }
    const models = result.models ?? [];
    setLocalModels(models);
    const usable = models.filter((m) => m.vision !== false);
    // 모델이 아직 없으면 첫 비전 모델을 고른다
    if (!cfg.model && usable[0]) updateLocal({ model: usable[0].name });
    setLocalTest({
      status: 'ok',
      detail: ui('모델 {count}개, 이미지 지원 {vision}개', {
        count: models.length,
        vision: models.filter((m) => m.vision === true).length,
      }),
    });
  };

  const detailLabels: Record<LocalImageDetail, string> = {
    low: ui('가볍게'),
    standard: ui('보통'),
    high: ui('자세히'),
  };
  const modelOptions = localModels.length
    ? localModels
    : localCfg.model
      ? [{ name: localCfg.model, vision: null } as LocalModelInfo]
      : [];
  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://<host>';

  const localSection = (
    <>
      <div className="sv2-settings-row">
        <div className="sv2-settings-row-text">
          <strong>{ui('로컬 AI (Ollama)')}</strong>
          <span>{ui('내 PC의 Ollama로 분석합니다. 프레임이 PC 밖으로 나가지 않고 키도 필요 없습니다.')}</span>
        </div>
        <button
          type="button"
          className="sv2-switch"
          data-on={localOn}
          aria-label={ui('로컬 AI (Ollama)')}
          onClick={toggleLocal}
        />
      </div>
      {localOn && (
        <>
          <div className="sv2-settings-row">
            <div className="sv2-settings-row-text">
              <strong>{ui('Ollama 주소')}</strong>
              <span>{ui('기본값: {url}', { url: DEFAULT_LOCAL_AI_BASE_URL })}</span>
            </div>
            <div className="sv2-settings-chips">
              <input
                type="text"
                className="sv2-input"
                placeholder={DEFAULT_LOCAL_AI_BASE_URL}
                value={localUrl}
                onChange={(e) => setLocalUrl(e.target.value)}
                onBlur={() => {
                  const cfg = setStoredLocalAiConfig({ baseUrl: localUrl });
                  setLocalCfg(cfg);
                  setLocalUrl(cfg.baseUrl);
                }}
                aria-label={ui('Ollama 주소')}
              />
              <button
                type="button"
                className="sv2-settings-chip"
                data-active={localUrl.trim() === SAME_ORIGIN_OLLAMA_BASE_URL}
                onClick={() => void runLocalTest(SAME_ORIGIN_OLLAMA_BASE_URL)}
                disabled={localTest.status === 'testing'}
              >
                {ui('/ollama 프록시 사용')}
              </button>
              <button
                type="button"
                className="sv2-settings-chip"
                onClick={() => void runLocalTest()}
                disabled={localTest.status === 'testing'}
              >
                {localTest.status === 'testing' ? ui('확인 중...') : ui('모델 찾기')}
              </button>
            </div>
          </div>
          {localTest.status === 'ok' || localTest.status === 'fail' ? (
            <p className="sv2-settings-row-text" role="status">
              <span>
                {localTest.status === 'ok' ? ui('✅ 연결됨') : ui('⚠️ 연결 실패')}
                {localTest.detail ? ` (${localTest.detail})` : ''}
              </span>
            </p>
          ) : null}
          {localTest.status === 'fail' && (
            <div className="sv2-settings-row-text" role="note">
              <span>{ui('1. Ollama가 켜져 있는지 확인하세요.')}</span>
              <span>
                {ui('2. 이 사이트가 Ollama에 접속할 수 있게 OLLAMA_ORIGINS={origin} 을 설정하고 Ollama를 다시 시작하세요.', {
                  origin,
                })}
              </span>
              {typeof window !== 'undefined' &&
              window.location.protocol === 'https:' &&
              /^http:\/\//i.test(localUrl.trim()) ? (
                <span>
                  {ui('3. HTTPS(Coolify 등)에서는 브라우저가 http:// LAN 주소를 차단합니다. 컨테이너에 OLLAMA_UPSTREAM을 설정하고 "/ollama 프록시 사용"을 눌러 보세요.')}
                </span>
              ) : (
                <span>{ui('3. Safari 등 일부 브라우저는 https 페이지에서 http://localhost 접속을 막습니다. Chrome·Edge·Firefox를 써 보세요.')}</span>
              )}
            </div>
          )}
          <div className="sv2-settings-row">
            <div className="sv2-settings-row-text">
              <strong>{ui('모델')}</strong>
              <span>
                {ui('이미지를 읽는 모델이 필요합니다. 추천: {models}', {
                  models: RECOMMENDED_LOCAL_VISION_MODELS.join(', '),
                })}
              </span>
            </div>
            <select
              className="sv2-input"
              value={localCfg.model}
              onChange={(e) => updateLocal({ model: e.target.value })}
              aria-label={ui('모델')}
            >
              {!localCfg.model && <option value="">{ui('모델 찾기를 눌러 주세요')}</option>}
              {modelOptions.map((m) => (
                <option key={m.name} value={m.name} disabled={m.vision === false}>
                  {m.name}
                  {m.sizeLabel ? ` · ${m.sizeLabel}` : ''}
                  {m.vision === false ? ` (${ui('이미지 미지원')})` : ''}
                </option>
              ))}
            </select>
          </div>
          <div className="sv2-settings-row">
            <div className="sv2-settings-row-text">
              <strong>{ui('이미지 양')}</strong>
              <span>{ui('느린 PC는 가볍게. 자세히는 더 정확하지만 메모리와 시간이 더 듭니다.')}</span>
            </div>
            <div className="sv2-settings-chips">
              {(Object.keys(detailLabels) as LocalImageDetail[]).map((d) => (
                <button
                  key={d}
                  type="button"
                  className="sv2-settings-chip"
                  data-active={localCfg.imageDetail === d}
                  aria-pressed={localCfg.imageDetail === d}
                  onClick={() => updateLocal({ imageDetail: d })}
                >
                  {detailLabels[d]}
                </button>
              ))}
            </div>
          </div>
        </>
      )}
    </>
  );

  const route = localOn
    ? ui('지금 경로: 로컬 Ollama {model}', { model: localCfg.model || ui('모델 미선택') })
    : !hostedOn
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
              <span>{ui('여러 사람이 동시에 쓸 때 순서대로 분석합니다. 직접 배포한 분석 서버가 있을 때만 켜세요.')}</span>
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

      {localSection}

      <p className="sv2-settings-row-text" role="note">
        <span>{route}</span>
        {!hostedOn && !localOn && (
          <span>{ui('AI 분석을 쓰려면 다시 켜거나, 로컬 모델(Ollama) 또는 내 API 키 직접 연결을 설정하세요.')}</span>
        )}
      </p>
    </>
  );
};
