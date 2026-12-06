import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { Modal } from '../../../components/ui/Modal/Modal';
import { Icon } from '../../../components/ui/Icon/Icon';
import { Mascot } from '../../../components/ui/Mascot/Mascot';
import { useSpaceMode } from '../../../hooks/useSpaceMode';
import { telegramService } from '../../../services/telegramService';
import {
  BUDGET_OPTIONS,
  POPULAR_CITIES,
  QUICK_CITIES,
  DateIdeaBudget,
  DateIdeaType,
  ResolvedDateIdea,
  formatCityPhrase,
  formatCostRange,
  formatScenarioWithCity,
  getCityClimate,
  getCurrentSeason,
  getIdeaMascot,
  getSeasonMeta,
  getTypeIcon,
  getTypeLabel,
  getTypeOptions,
  pickDateIdea,
} from '../../../data/dateIdeas';
import './DateIdeaModal.css';

const CITY_STORAGE_KEY = 'lovia_idea_city';
const RECENT_CITIES_KEY = 'lovia_recent_cities';
const MAX_RECENT_CITIES = 8;

interface RemoteCityOption {
  name: string;
  region?: string;
}

function loadSavedCity(): string {
  try {
    return localStorage.getItem(CITY_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

function saveCurrentCity(city: string): void {
  try {
    const trimmed = city.trim();
    if (trimmed) {
      localStorage.setItem(CITY_STORAGE_KEY, trimmed);
    } else {
      localStorage.removeItem(CITY_STORAGE_KEY);
    }
  } catch {
    // ignore storage quota errors
  }
}

function loadRecentCities(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_CITIES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
      .slice(0, MAX_RECENT_CITIES);
  } catch {
    return [];
  }
}

function persistRecentCity(city: string): string[] {
  const clean = city.trim();
  if (!clean) return loadRecentCities();
  const prev = loadRecentCities().filter(
    (item) => item.toLowerCase() !== clean.toLowerCase()
  );
  const next = [clean, ...prev].slice(0, MAX_RECENT_CITIES);
  try {
    localStorage.setItem(RECENT_CITIES_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

export interface DateIdeaModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAddToPlans: (idea: ResolvedDateIdea, city: string) => void;
  plannedIdeaIds?: Set<string>;
}

export const DateIdeaModal: React.FC<DateIdeaModalProps> = ({
  isOpen,
  onClose,
  onAddToPlans,
  plannedIdeaIds,
}) => {
  const { isFriendship, spaceType } = useSpaceMode();

  const [step, setStep] = useState<'filters' | 'result'>('filters');
  const [city, setCity] = useState<string>(() => loadSavedCity());
  const [recentCities, setRecentCities] = useState<string[]>(() => loadRecentCities());
  const [isCityDropdownOpen, setIsCityDropdownOpen] = useState(false);
  const [remoteCities, setRemoteCities] = useState<RemoteCityOption[]>([]);
  const [isSearchingRemote, setIsSearchingRemote] = useState(false);

  const [budget, setBudget] = useState<DateIdeaBudget>('low');
  const [customBudgetInput, setCustomBudgetInput] = useState<string>('');
  const [budgetError, setBudgetError] = useState<string | null>(null);
  const [ideaType, setIdeaType] = useState<DateIdeaType>('romantic');

  const [currentIdea, setCurrentIdea] = useState<ResolvedDateIdea | null>(null);
  const [activeNumericBudget, setActiveNumericBudget] = useState<number | null>(1500);
  const [resultKey, setResultKey] = useState(0);

  const seenIdsRef = useRef<Set<string>>(new Set());
  const cityAnchorRef = useRef<HTMLDivElement | null>(null);
  const customBudgetInputRef = useRef<HTMLInputElement | null>(null);

  const currentSeason = useMemo(() => getCurrentSeason(), []);
  const seasonMeta = useMemo(() => getSeasonMeta(currentSeason), [currentSeason]);

  // Сбрасываем шаг на фильтры при каждом новом открытии
  useEffect(() => {
    if (isOpen) {
      setStep('filters');
      setCity(loadSavedCity());
      setRecentCities(loadRecentCities());
      setIsCityDropdownOpen(false);
      setBudgetError(null);
    }
  }, [isOpen]);

  // Закрываем дропдаун города при клике вне блока
  useEffect(() => {
    if (!isCityDropdownOpen) return;
    const handlePointerDown = (ev: PointerEvent) => {
      if (cityAnchorRef.current && !cityAnchorRef.current.contains(ev.target as Node)) {
        setIsCityDropdownOpen(false);
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, [isCityDropdownOpen]);

  const trimmedCity = city.trim();
  const normalizedQuery = trimmedCity.toLowerCase();
  const cityClimate = useMemo(() => getCityClimate(trimmedCity), [trimmedCity]);

  // Локальная фильтрация недавних городов
  const filteredRecentCities = useMemo(() => {
    if (!normalizedQuery) return recentCities.slice(0, 5);
    return recentCities.filter((c) => c.toLowerCase().includes(normalizedQuery)).slice(0, 4);
  }, [recentCities, normalizedQuery]);

  // Локальная фильтрация 70+ городов РФ и СНГ
  const filteredLocalCities = useMemo(() => {
    const recentSet = new Set(filteredRecentCities.map((c) => c.toLowerCase()));
    if (!normalizedQuery) {
      return POPULAR_CITIES.filter((c) => !recentSet.has(c.toLowerCase())).slice(0, 8);
    }
    const startsWith: string[] = [];
    const contains: string[] = [];
    for (const c of POPULAR_CITIES) {
      const lower = c.toLowerCase();
      if (recentSet.has(lower)) continue;
      if (lower.startsWith(normalizedQuery)) {
        startsWith.push(c);
      } else if (lower.includes(normalizedQuery)) {
        contains.push(c);
      }
    }
    return [...startsWith, ...contains].slice(0, 7);
  }, [normalizedQuery, filteredRecentCities]);

  // Debounced-поиск редких/небольших городов через Nominatim, если локальных совпадений мало
  useEffect(() => {
    if (!isCityDropdownOpen || trimmedCity.length < 3 || filteredLocalCities.length >= 4) {
      setRemoteCities([]);
      setIsSearchingRemote(false);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setIsSearchingRemote(true);
      try {
        const url = `https://nominatim.openstreetmap.org/search?format=json&accept-language=ru&addressdetails=1&featuretype=city&limit=5&q=${encodeURIComponent(
          trimmedCity
        )}`;
        const res = await fetch(url, {
          signal: controller.signal,
          headers: { Accept: 'application/json' },
        });
        if (!res.ok) {
          setRemoteCities([]);
          return;
        }
        const data: Array<{
          name?: string;
          display_name?: string;
          address?: {
            city?: string;
            town?: string;
            village?: string;
            state?: string;
            country?: string;
          };
        }> = await res.json();

        const existingLower = new Set([
          ...filteredRecentCities.map((c) => c.toLowerCase()),
          ...filteredLocalCities.map((c) => c.toLowerCase()),
        ]);

        const parsed: RemoteCityOption[] = [];
        for (const item of data) {
          const name = (
            item.address?.city ||
            item.address?.town ||
            item.address?.village ||
            item.name ||
            item.display_name?.split(',')[0] ||
            ''
          ).trim();
          if (!name) continue;
          const key = name.toLowerCase();
          if (existingLower.has(key)) continue;
          existingLower.add(key);
          const region = [item.address?.state, item.address?.country]
            .filter(Boolean)
            .join(', ');
          parsed.push({ name, region: region || undefined });
        }
        setRemoteCities(parsed);
      } catch {
        setRemoteCities([]);
      } finally {
        setIsSearchingRemote(false);
      }
    }, 400);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [trimmedCity, isCityDropdownOpen, filteredLocalCities, filteredRecentCities]);

  const hasExactCityInList = useMemo(() => {
    if (!normalizedQuery) return true;
    return (
      filteredRecentCities.some((c) => c.toLowerCase() === normalizedQuery) ||
      filteredLocalCities.some((c) => c.toLowerCase() === normalizedQuery) ||
      remoteCities.some((c) => c.name.toLowerCase() === normalizedQuery)
    );
  }, [normalizedQuery, filteredRecentCities, filteredLocalCities, remoteCities]);

  const handleCityInputChange = (val: string) => {
    setCity(val);
    saveCurrentCity(val);
    setIsCityDropdownOpen(true);
  };

  const handleSelectCity = (selected: string) => {
    const clean = selected.trim();
    telegramService.hapticImpact('light');
    setCity(clean);
    saveCurrentCity(clean);
    if (clean) {
      setRecentCities(persistRecentCity(clean));
    }
    setIsCityDropdownOpen(false);
  };

  const handleSelectQuickCity = (quickCity: string) => {
    telegramService.hapticImpact('light');
    if (trimmedCity.toLowerCase() === quickCity.toLowerCase()) {
      setCity('');
      saveCurrentCity('');
    } else {
      setCity(quickCity);
      saveCurrentCity(quickCity);
      setRecentCities(persistRecentCity(quickCity));
    }
    setIsCityDropdownOpen(false);
  };

  const parseCustomAmount = (): number | null => {
    const clean = customBudgetInput.trim().replace(/\s+/g, '');
    if (!clean) return null;
    const parsed = Number(clean);
    if (!Number.isFinite(parsed) || parsed < 0) return null;
    return Math.round(parsed);
  };

  const rollIdea = useCallback(
    (
      selectedType: DateIdeaType,
      selectedBudget: DateIdeaBudget,
      customAmount: number | null,
      selectedCity: string,
      prevId?: string | null
    ) => {
      const { idea, numericBudget } = pickDateIdea({
        type: selectedType,
        budget: selectedBudget,
        customAmount,
        city: selectedCity,
        season: currentSeason,
        spaceType,
        seenIds: seenIdsRef.current,
        lastIdeaId: prevId,
      });
      setCurrentIdea(idea);
      setActiveNumericBudget(numericBudget);
      setResultKey((k) => k + 1);
      setStep('result');
    },
    [spaceType, currentSeason]
  );

  const handleGenerate = () => {
    const customAmount = budget === 'custom' ? parseCustomAmount() : null;
    if (budget === 'custom' && customAmount === null) {
      setBudgetError('Введите сумму в рублях (или 0 для бесплатных идей)');
      customBudgetInputRef.current?.focus();
      telegramService.hapticNotification('warning');
      return;
    }

    setBudgetError(null);
    setIsCityDropdownOpen(false);
    telegramService.hapticImpact('medium');

    if (trimmedCity) {
      saveCurrentCity(trimmedCity);
      setRecentCities(persistRecentCity(trimmedCity));
    }

    rollIdea(ideaType, budget, customAmount, trimmedCity, currentIdea?.id);
  };

  const handleAnotherIdea = () => {
    telegramService.hapticImpact('light');
    const customAmount = budget === 'custom' ? parseCustomAmount() : null;
    rollIdea(ideaType, budget, customAmount, trimmedCity, currentIdea?.id);
  };

  const handleOpenMaps = () => {
    if (!currentIdea?.placeQuery || !trimmedCity) return;
    telegramService.hapticImpact('light');
    const url = `https://yandex.ru/maps/?text=${encodeURIComponent(
      `${currentIdea.placeQuery} ${trimmedCity}`
    )}`;
    telegramService.openLink(url);
  };

  const handlePlanClick = () => {
    if (!currentIdea) return;
    telegramService.hapticImpact('medium');
    onAddToPlans(currentIdea, trimmedCity);
  };

  const typeOptions = getTypeOptions(isFriendship);
  const modalTitle = isFriendship ? 'Придумать встречу' : 'Придумать свидание';
  const isCurrentPlanned = Boolean(currentIdea && plannedIdeaIds?.has(currentIdea.id));

  const seasonFilterBadgeText = trimmedCity
    ? currentSeason === 'winter' && cityClimate === 'mild'
      ? `${seasonMeta.label} · г. ${trimmedCity} · мягкий климат`
      : `${seasonMeta.label} · г. ${trimmedCity}`
    : `${seasonMeta.label} · с учётом погоды`;

  const resultSeasonBadgeText = trimmedCity
    ? `${seasonMeta.label} · г. ${trimmedCity}`
    : seasonMeta.label;

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={modalTitle} className="date-idea-modal">
      {step === 'filters' ? (
        <div className="date-idea-filters">
          {/* Сезонный индикатор */}
          <div className="date-idea-season-bar">
            <span className="date-idea-season-pill paper-tag">
              <Icon name={seasonMeta.icon} size={13} className="date-idea-season-pill__icon" />
              <span>{seasonFilterBadgeText}</span>
            </span>
          </div>

          {/* 1. Город с выпадающим автодополнением */}
          <div className="date-idea-field">
            <label htmlFor="date-idea-city-input" className="date-idea-field__label">
              Город <span className="date-idea-field__optional">(необязательно)</span>
            </label>

            <div className="date-idea-city-anchor" ref={cityAnchorRef}>
              <div className="date-idea-city-input-wrap">
                <Icon name="pin" size={16} className="date-idea-city-input-icon" />
                <input
                  id="date-idea-city-input"
                  type="text"
                  className="date-idea-city-input"
                  value={city}
                  onFocus={() => setIsCityDropdownOpen(true)}
                  onChange={(e) => handleCityInputChange(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                      setIsCityDropdownOpen(false);
                    } else if (e.key === 'Enter') {
                      e.preventDefault();
                      if (trimmedCity) {
                        handleSelectCity(trimmedCity);
                      } else {
                        setIsCityDropdownOpen(false);
                      }
                    }
                  }}
                  placeholder="Начните вводить город..."
                  autoComplete="off"
                  role="combobox"
                  aria-expanded={isCityDropdownOpen}
                  aria-controls="date-idea-city-listbox"
                  aria-autocomplete="list"
                  maxLength={50}
                />
                {city && (
                  <button
                    type="button"
                    className="date-idea-city-clear"
                    onClick={() => {
                      setCity('');
                      saveCurrentCity('');
                      setIsCityDropdownOpen(true);
                    }}
                    aria-label="Очистить город"
                  >
                    <Icon name="close" size={14} />
                  </button>
                )}
              </div>

              {isCityDropdownOpen && (
                <div
                  id="date-idea-city-listbox"
                  role="listbox"
                  className="date-idea-city-dropdown sketch-card"
                >
                  {filteredRecentCities.length > 0 && (
                    <div className="date-idea-city-dropdown__group">
                      <span className="date-idea-city-dropdown__heading">Недавние</span>
                      {filteredRecentCities.map((rc) => {
                        const selected = trimmedCity.toLowerCase() === rc.toLowerCase();
                        return (
                          <button
                            key={`recent-${rc}`}
                            type="button"
                            role="option"
                            aria-selected={selected}
                            className={`date-idea-city-dropdown__item ${
                              selected ? 'date-idea-city-dropdown__item--selected' : ''
                            }`}
                            onClick={() => handleSelectCity(rc)}
                          >
                            <Icon
                              name="clock"
                              size={13}
                              className="date-idea-city-dropdown__icon"
                            />
                            <span className="date-idea-city-dropdown__name">{rc}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {filteredLocalCities.length > 0 && (
                    <div className="date-idea-city-dropdown__group">
                      <span className="date-idea-city-dropdown__heading">
                        {normalizedQuery ? 'Подходящие города' : 'Популярные города'}
                      </span>
                      {filteredLocalCities.map((lc) => {
                        const selected = trimmedCity.toLowerCase() === lc.toLowerCase();
                        return (
                          <button
                            key={`local-${lc}`}
                            type="button"
                            role="option"
                            aria-selected={selected}
                            className={`date-idea-city-dropdown__item ${
                              selected ? 'date-idea-city-dropdown__item--selected' : ''
                            }`}
                            onClick={() => handleSelectCity(lc)}
                          >
                            <Icon name="pin" size={13} className="date-idea-city-dropdown__icon" />
                            <span className="date-idea-city-dropdown__name">{lc}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {isSearchingRemote && (
                    <div className="date-idea-city-dropdown__status">Ищем город на карте...</div>
                  )}

                  {remoteCities.length > 0 && (
                    <div className="date-idea-city-dropdown__group">
                      <span className="date-idea-city-dropdown__heading">Найдено на карте</span>
                      {remoteCities.map((rc) => (
                        <button
                          key={`remote-${rc.name}-${rc.region || ''}`}
                          type="button"
                          role="option"
                          aria-selected={trimmedCity.toLowerCase() === rc.name.toLowerCase()}
                          className="date-idea-city-dropdown__item"
                          onClick={() => handleSelectCity(rc.name)}
                        >
                          <Icon name="pin" size={13} className="date-idea-city-dropdown__icon" />
                          <span className="date-idea-city-dropdown__text-col">
                            <span className="date-idea-city-dropdown__name">{rc.name}</span>
                            {rc.region && (
                              <span className="date-idea-city-dropdown__region">{rc.region}</span>
                            )}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}

                  {trimmedCity.length >= 2 && !hasExactCityInList && (
                    <button
                      type="button"
                      className="date-idea-city-dropdown__item date-idea-city-dropdown__item--custom"
                      onClick={() => handleSelectCity(trimmedCity)}
                    >
                      <Icon name="check" size={14} className="date-idea-city-dropdown__icon" />
                      <span className="date-idea-city-dropdown__name">
                        Выбрать «{trimmedCity}»
                      </span>
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="date-idea-city-chips" role="group" aria-label="Быстрый выбор города">
              {QUICK_CITIES.map((quickCity) => {
                const isActive = trimmedCity.toLowerCase() === quickCity.toLowerCase();
                return (
                  <button
                    key={quickCity}
                    type="button"
                    className={`date-idea-city-chip paper-tag ${
                      isActive ? 'date-idea-city-chip--active' : ''
                    }`}
                    onClick={() => handleSelectQuickCity(quickCity)}
                    aria-pressed={isActive}
                  >
                    {quickCity}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Бюджет (4 базовых + 5-я кнопка «Своя сумма») */}
          <div className="date-idea-field">
            <span className="date-idea-field__label">Бюджет</span>
            <div
              className="date-idea-grid date-idea-grid--budget"
              role="group"
              aria-label="Выбор бюджета"
            >
              {BUDGET_OPTIONS.map((opt) => {
                const isActive = budget === opt.id;
                const isCustomBtn = opt.id === 'custom';
                return (
                  <button
                    key={opt.id}
                    type="button"
                    className={`date-idea-option sketch-pill ${
                      isActive ? 'date-idea-option--active' : ''
                    } ${isCustomBtn ? 'date-idea-option--full' : ''}`}
                    onClick={() => {
                      telegramService.hapticImpact('light');
                      setBudget(opt.id);
                      setBudgetError(null);
                      if (isCustomBtn) {
                        window.setTimeout(() => customBudgetInputRef.current?.focus(), 60);
                      }
                    }}
                    aria-pressed={isActive}
                  >
                    {isCustomBtn && (
                      <Icon name="edit" size={14} className="date-idea-option__icon" />
                    )}
                    <span className="date-idea-option__text">{opt.label}</span>
                  </button>
                );
              })}
            </div>

            {budget === 'custom' && (
              <div className="date-idea-custom-budget">
                <div className="date-idea-custom-budget__wrap">
                  <input
                    ref={customBudgetInputRef}
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={500000}
                    step={100}
                    className="date-idea-custom-budget__input"
                    value={customBudgetInput}
                    onChange={(e) => {
                      setCustomBudgetInput(e.target.value);
                      if (budgetError) setBudgetError(null);
                    }}
                    placeholder="Например, 800"
                    aria-label="Свой бюджет в рублях"
                  />
                  <span className="date-idea-custom-budget__currency" aria-hidden="true">
                    ₽
                  </span>
                </div>
                {budgetError && (
                  <span className="date-idea-custom-budget__error" role="alert">
                    {budgetError}
                  </span>
                )}
              </div>
            )}
          </div>

          {/* 3. Тип свидания / встречи (2×3) */}
          <div className="date-idea-field">
            <span className="date-idea-field__label">
              {isFriendship ? 'Настроение встречи' : 'Тип свидания'}
            </span>
            <div
              className="date-idea-grid date-idea-grid--types"
              role="group"
              aria-label="Выбор типа"
            >
              {typeOptions.map((opt) => {
                const isActive = ideaType === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    className={`date-idea-option sketch-pill ${
                      isActive ? 'date-idea-option--active' : ''
                    }`}
                    onClick={() => {
                      telegramService.hapticImpact('light');
                      setIdeaType(opt.id);
                    }}
                    aria-pressed={isActive}
                  >
                    <Icon name={opt.icon} size={15} className="date-idea-option__icon" />
                    <span className="date-idea-option__text">{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Главная кнопка подбора */}
          <button
            type="button"
            className="btn btn--primary sketch-pill date-idea-generate-btn"
            onClick={handleGenerate}
          >
            <Icon name="sparkles" size={16} />
            <span>Придумать идею</span>
          </button>
        </div>
      ) : (
        currentIdea && (
          <div className="date-idea-result-screen">
            {/* Верхняя панель: назад к фильтрам + бейджи сезона, бюджета и типа */}
            <div className="date-idea-result-topbar">
              <button
                type="button"
                className="date-idea-back-btn"
                onClick={() => {
                  telegramService.hapticImpact('light');
                  setStep('filters');
                }}
              >
                <Icon name="chevron-left" size={16} />
                <span>Изменить параметры</span>
              </button>

              <div className="date-idea-badges">
                <span className="date-idea-badge date-idea-badge--season paper-tag">
                  <Icon name={seasonMeta.icon} size={13} className="date-idea-badge__icon" />
                  <span>{resultSeasonBadgeText}</span>
                </span>
                <span className="date-idea-badge paper-tag">
                  <Icon name="wallet" size={13} className="date-idea-badge__icon" />
                  <span>
                    {formatCostRange(
                      currentIdea.minCost,
                      currentIdea.maxCost,
                      activeNumericBudget
                    )}
                  </span>
                </span>
                <span className="date-idea-badge paper-tag">
                  <Icon
                    name={getTypeIcon(currentIdea.type, isFriendship)}
                    size={13}
                    className="date-idea-badge__icon"
                  />
                  <span>{getTypeLabel(currentIdea.type, isFriendship)}</span>
                </span>
              </div>
            </div>

            {/* Скрапбук-карточка готовой идеи */}
            <article key={resultKey} className="date-idea-result-card sketch-card">
              <div className="date-idea-result-card__hero">
                <div className="date-idea-result-card__mascot" aria-hidden="true">
                  <Mascot name={getIdeaMascot(currentIdea.type, isFriendship)} size={66} eager />
                </div>
                <h3 className="date-idea-result-card__title">{currentIdea.title}</h3>
              </div>

              <p className="date-idea-result-card__desc">
                {formatScenarioWithCity(
                  currentIdea.description,
                  trimmedCity,
                  currentIdea.placeQuery,
                  currentIdea.citySpots
                )}
              </p>

              {/* Реальный блок «Где провести» с учётом выбранного города */}
              {trimmedCity && currentIdea.placeQuery && (
                <div className="date-idea-meta-box">
                  <span className="date-idea-meta-box__title">
                    <Icon name="pin" size={14} className="date-idea-meta-box__icon" />
                    <span>Где провести {formatCityPhrase(trimmedCity)}</span>
                  </span>
                  <p className="date-idea-meta-box__text">
                    {currentIdea.citySpots
                      ? `Отлично подойдут: ${currentIdea.citySpots}.`
                      : `Посмотрите лучшие места ${formatCityPhrase(trimmedCity)} по запросу «${
                          currentIdea.placeQuery
                        }» по кнопке карты ниже.`}
                  </p>
                </div>
              )}

              {/* Сезонная адаптация под погоду и климат */}
              {currentIdea.seasonTip && (
                <div className="date-idea-meta-box">
                  <span className="date-idea-meta-box__title">
                    <Icon name={seasonMeta.icon} size={14} className="date-idea-meta-box__icon" />
                    <span>
                      По погоде ({seasonMeta.adverb}
                      {currentIdea.season === 'winter' && currentIdea.climate === 'mild'
                        ? ', мягкий климат'
                        : ''}
                      )
                    </span>
                  </span>
                  <p className="date-idea-meta-box__text">{currentIdea.seasonTip}</p>
                </div>
              )}

              {/* Реальный расчёт бюджета и разбивка расходов */}
              <div className="date-idea-meta-box">
                <span className="date-idea-meta-box__title">
                  <Icon name="wallet" size={14} className="date-idea-meta-box__icon" />
                  <span>
                    Ориентировочный расход:{' '}
                    {formatCostRange(
                      currentIdea.minCost,
                      currentIdea.maxCost,
                      activeNumericBudget
                    )}
                  </span>
                </span>
                <p className="date-idea-meta-box__text">{currentIdea.costBreakdown}</p>
                {currentIdea.budgetNote && (
                  <p className="date-idea-meta-box__note">{currentIdea.budgetNote}</p>
                )}
              </div>

              {currentIdea.prepTips.length > 0 && (
                <div className="date-idea-prep">
                  <span className="date-idea-prep__title">Что подготовить</span>
                  <ul className="date-idea-prep__list">
                    {currentIdea.prepTips.map((tip, idx) => (
                      <li key={idx} className="date-idea-prep__item">
                        <Icon name="sparkles" size={12} className="date-idea-prep__dot" />
                        <span>{tip}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </article>

            {/* Кнопки действий */}
            <div className="date-idea-actions">
              {currentIdea.placeQuery && trimmedCity && (
                <button
                  type="button"
                  className="date-idea-action-btn date-idea-action-btn--maps sketch-pill"
                  onClick={handleOpenMaps}
                >
                  <Icon name="pin" size={15} />
                  <span>Найти места в г. {trimmedCity}</span>
                </button>
              )}

              <button
                type="button"
                className="btn btn--primary sketch-pill date-idea-action-btn date-idea-action-btn--plan"
                onClick={handlePlanClick}
              >
                <Icon name={isCurrentPlanned ? 'check' : 'calendar'} size={15} />
                <span>
                  {isCurrentPlanned ? 'Добавлено в планы' : 'В планы (напоминание)'}
                </span>
              </button>

              <button
                type="button"
                className="date-idea-action-btn date-idea-action-btn--reroll sketch-pill"
                onClick={handleAnotherIdea}
              >
                <Icon name="dice" size={15} />
                <span>Другая идея</span>
              </button>
            </div>
          </div>
        )
      )}
    </Modal>
  );
};
