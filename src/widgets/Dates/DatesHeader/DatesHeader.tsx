import React from 'react';
import { DateMemorySort } from '../../../types/dates';
import { Icon } from '../../../components/ui/Icon/Icon';
import { Mascot } from '../../../components/ui/Mascot/Mascot';
import { SketchUnderline, SketchDoodle } from '../../../components/ui/SketchDecor/SketchDecor';
import { telegramService } from '../../../services/telegramService';
import { useSpaceMode } from '../../../hooks/useSpaceMode';
import './DatesHeader.css';

export interface DatesHeaderProps {
  sortOrder: DateMemorySort;
  onSortChange: (sort: DateMemorySort) => void;
  availableYears: string[];
  selectedYear: string;
  onYearChange: (year: string) => void;
  onOpenDateIdeas: () => void;
}

export const DatesHeader: React.FC<DatesHeaderProps> = ({
  sortOrder,
  onSortChange,
  availableYears,
  selectedYear,
  onYearChange,
  onOpenDateIdeas,
}) => {
  const { isFriendship } = useSpaceMode();

  const handleOpenIdeas = () => {
    telegramService.hapticImpact('light');
    onOpenDateIdeas();
  };

  return (
    <header
      className="dates-header"
      aria-label={isFriendship ? 'Шапка дневника встреч' : 'Шапка дневника свиданий'}
    >
      {/* 1. Header Title */}
      <div className="dates-header__hero">
        <div className="dates-header__titles">
          <div className="dates-header__title-row">
            <h1 className="dates-header__title">{isFriendship ? 'Встречи' : 'Свидания'}</h1>
            <SketchDoodle type="sparkle" size={16} className="dates-header__doodle-sparkle" />
          </div>
          <SketchUnderline width={76} variant="wave" className="dates-header__title-underline" />
        </div>

        {/* 2. Prominent Scrapbook Card: «Придумать свидание / встречу» */}
        <article
          className="dates-idea-hero sketch-card"
          role="button"
          tabIndex={0}
          onClick={handleOpenIdeas}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              handleOpenIdeas();
            }
          }}
          aria-label={
            isFriendship
              ? 'Придумать встречу. Подберём готовую идею под ваш город, бюджет и настроение.'
              : 'Придумать свидание. Подберём готовую идею под ваш город, бюджет и настроение.'
          }
        >
          <div className="dates-idea-hero__top">
            <div className="dates-idea-hero__content">
              <h2 className="dates-idea-hero__title">
                Придумать{' '}
                <span className="dates-idea-hero__title-end">
                  {isFriendship ? 'встречу' : 'свидание'}
                  <Icon name="sparkles" size={17} className="dates-idea-hero__title-icon" />
                </span>
              </h2>
              <p className="dates-idea-hero__desc">
                Не знаете, куда сходить? Подберём готовую идею под ваш город, бюджет и настроение
              </p>
            </div>

            <div className="dates-idea-hero__mascot" aria-hidden="true">
              <Mascot
                name={isFriendship ? '12_date_coffee' : '34_lying_dreaming'}
                size={68}
                eager
              />
            </div>
          </div>

          <span className="btn btn--primary sketch-pill dates-idea-hero__cta">
            <span>Подобрать идею</span>
            <Icon name="arrow-right" size={16} />
          </span>
        </article>
      </div>

      {/* 3. Unified Controls: Compact Years Tabs + Sort Toggle */}
      <div className="dates-header__controls">
        <div className="dates-header__years-scroll" role="tablist" aria-label="Фильтр по годам">
          <button
            type="button"
            role="tab"
            aria-selected={selectedYear === 'all'}
            className={`dates-header__year-pill ${
              selectedYear === 'all' ? 'dates-header__year-pill--active' : ''
            }`}
            onClick={() => onYearChange('all')}
          >
            Все годы
          </button>
          {availableYears.map((year) => (
            <button
              key={year}
              type="button"
              role="tab"
              aria-selected={selectedYear === year}
              className={`dates-header__year-pill ${
                selectedYear === year ? 'dates-header__year-pill--active' : ''
              }`}
              onClick={() => onYearChange(year)}
            >
              {year}
            </button>
          ))}
        </div>

        <button
          type="button"
          className="dates-header__sort-btn"
          onClick={() => onSortChange(sortOrder === 'newest' ? 'oldest' : 'newest')}
          title={sortOrder === 'newest' ? 'Сначала новые' : 'Сначала старые'}
          aria-label={`Сортировка: ${sortOrder === 'newest' ? 'сначала новые' : 'сначала старые'}`}
        >
          <Icon name="sort" size={14} />
          <span>{sortOrder === 'newest' ? 'Сначала новые' : 'Сначала старые'}</span>
        </button>
      </div>
    </header>
  );
};
