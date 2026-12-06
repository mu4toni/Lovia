import { useState, useCallback, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useRelationship } from '../hooks/useRelationship';
import { MemorableDatesList } from '../widgets/Relationship/MemorableDatesList/MemorableDatesList';
import { CreateEditMemorableDateModal } from '../features/relationships/CreateEditMemorableDateModal/CreateEditMemorableDateModal';
import { MemorableDateDetailModal } from '../features/relationships/MemorableDateDetailModal/MemorableDateDetailModal';
import { DeleteMemorableDateDialog } from '../features/relationships/DeleteMemorableDateDialog/DeleteMemorableDateDialog';
import { RelationshipMilestonesModal } from '../components/relationship/RelationshipMilestonesModal';
import { AllDatesAlbumModal } from '../features/dates/AllDatesAlbumModal/AllDatesAlbumModal';
import { PhotoLightbox } from '../features/dates/PhotoLightbox/PhotoLightbox';
import { BottomActionButton } from '../components/ui/BottomActionButton/BottomActionButton';
import { useToast } from '../components/ui/Toast/ToastContext';
import { MemorableDate, CreateMemorableDateInput } from '../types/relationship';
import type { DateMemory } from '../types/dates';
import { dateMemoryService } from '../services/dateMemoryService';
import { Skeleton } from '../components/ui/Loading/Skeleton';
import { Mascot } from '../components/ui/Mascot/Mascot';
import { Icon } from '../components/ui/Icon/Icon';
import { Avatar } from '../components/ui/Avatar/Avatar';
import { AnniversaryProgressBar } from '../components/ui/AnniversaryProgress/AnniversaryProgressBar';
import { formatRussianDate, pluralizeRu } from '../utils/dateCalculations';
import { telegramService } from '../services/telegramService';
import { useSpaceMode } from '../hooks/useSpaceMode';
import './RelationshipPage.css';

export function RelationshipPage() {
  const navigate = useNavigate();
  const { isFriendship } = useSpaceMode();
  const {
    profile,
    startDate,
    anniversary,
    memorableDates,
    isLoading,
    addMemorableDate,
    updateMemorableDate,
    deleteMemorableDate,
  } = useRelationship();

  const { showToast } = useToast();

  const [dateMemories, setDateMemories] = useState<DateMemory[]>(() =>
    dateMemoryService.getDateMemories()
  );
  const [isAlbumModalOpen, setIsAlbumModalOpen] = useState(false);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isMilestonesOpen, setIsMilestonesOpen] = useState(false);
  const [selectedDate, setSelectedDate] = useState<MemorableDate | null>(null);
  const [editingDate, setEditingDate] = useState<MemorableDate | null>(null);
  const [deletingDate, setDeletingDate] = useState<MemorableDate | null>(null);
  const [lightboxState, setLightboxState] = useState<{
    photos: string[];
    index: number;
  } | null>(null);

  useEffect(() => {
    const syncMemories = () => setDateMemories(dateMemoryService.getDateMemories());
    syncMemories();
    window.addEventListener('lovia_dates_updated', syncMemories);
    window.addEventListener('lovia_couple_updated', syncMemories);
    window.addEventListener('lovia_couple_connected', syncMemories);
    window.addEventListener('lovia_couple_dissolved', syncMemories);
    return () => {
      window.removeEventListener('lovia_dates_updated', syncMemories);
      window.removeEventListener('lovia_couple_updated', syncMemories);
      window.removeEventListener('lovia_couple_connected', syncMemories);
      window.removeEventListener('lovia_couple_dissolved', syncMemories);
    };
  }, []);

  const datesStats = useMemo(() => {
    const totalPhotosCount = dateMemories.reduce(
      (sum, item) => sum + (Array.isArray(item.photos) ? item.photos.length : 0),
      0
    );
    return {
      heldDatesCount: dateMemories.length,
      totalPhotosCount,
    };
  }, [dateMemories]);

  const handleCreateOrEditSubmit = async (input: CreateMemorableDateInput) => {
    try {
      if (editingDate) {
        const updated = await updateMemorableDate(editingDate.id, input);
        if (updated && selectedDate?.id === updated.id) {
          setSelectedDate(updated);
        }
        showToast({
          title: 'Дата обновлена',
          message: `«${input.title}» успешно сохранена`,
          type: 'success',
        });
        setEditingDate(null);
      } else {
        await addMemorableDate(input);
        showToast({
          title: 'Памятная дата добавлена',
          message: `«${input.title}» добавлена в историю ${isFriendship ? 'дружбы' : 'пары'}`,
          type: 'love',
        });
      }
    } catch (err: any) {
      showToast({
        title: 'Ошибка сохранения',
        message: err.message || 'Не удалось сохранить дату в базе данных',
        type: 'info',
      });
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deletingDate) return;
    const title = deletingDate.title;
    const deletedId = deletingDate.id;
    try {
      await deleteMemorableDate(deletedId);
      if (selectedDate?.id === deletedId) {
        setSelectedDate(null);
      }
      showToast({
        title: 'Дата удалена',
        message: `«${title}» удалена из списка памятных дат`,
        type: 'info',
      });
      setDeletingDate(null);
    } catch (err: any) {
      showToast({
        title: 'Ошибка удаления',
        message: err.message || 'Не удалось удалить дату из базы данных',
        type: 'info',
      });
    }
  };

  const handleSelectDate = useCallback((date: MemorableDate) => {
    setSelectedDate(date);
  }, []);

  const handleEditDate = useCallback((date: MemorableDate) => {
    setEditingDate(date);
    setIsCreateModalOpen(true);
  }, []);

  const handleDeleteDate = useCallback((date: MemorableDate) => {
    setDeletingDate(date);
  }, []);

  const handleOpenLightbox = useCallback((photos: string[], index: number) => {
    setLightboxState({ photos, index });
  }, []);

  if (isLoading) {
    return (
      <div className="relationship-page">
        <Skeleton height={88} borderRadius="var(--radius-lg)" />
        <Skeleton height={78} borderRadius="var(--radius-lg)" />
        <Skeleton height={220} borderRadius="var(--radius-lg)" />
      </div>
    );
  }

  const daysLabel = pluralizeRu(anniversary.daysUntil, 'день', 'дня', 'дней');
  const yearsLabel = pluralizeRu(anniversary.yearsTogether, 'год', 'года', 'лет');
  const prevYears = Math.max(0, anniversary.yearsTogether - 1);
  const prevYearsLabel = pluralizeRu(prevYears, 'год', 'года', 'лет');
  const mark = isFriendship ? '✦' : '♥';
  const userName = profile?.user?.name || 'Вы';
  const partnerName = profile?.partner?.name || (isFriendship ? 'Друг' : 'Партнёр');
  const formattedStartDate = formatRussianDate(startDate);

  const heldDatesWord = isFriendship
    ? pluralizeRu(datesStats.heldDatesCount, 'встреча', 'встречи', 'встреч')
    : pluralizeRu(datesStats.heldDatesCount, 'свидание', 'свидания', 'свиданий');
  const photosWord = pluralizeRu(
    datesStats.totalPhotosCount,
    'фотография',
    'фотографии',
    'фотографий'
  );

  const anyOverlayOpen =
    isCreateModalOpen ||
    isMilestonesOpen ||
    isAlbumModalOpen ||
    Boolean(selectedDate) ||
    Boolean(deletingDate) ||
    Boolean(lightboxState);

  return (
    <div className="relationship-page">
      {/* 1. Redesigned Header: Handwritten Title + Subtitle + Bean */}
      <header className="relationship-page__header">
        <div className="relationship-page__hero-row">
          <div className="relationship-page__header-left">
            <h1 className="relationship-page__title">
              {isFriendship ? 'Наша дружба ' : 'Наша история '}
              <span className="relationship-page__title-mark" aria-hidden="true">
                {isFriendship ? '✦' : '♥'}
              </span>
            </h1>
            <p className="relationship-page__subtitle">
              Маленькие моменты, которые делают вас ближе
            </p>
          </div>
          <div className="relationship-page__peeking-mascot" aria-hidden="true">
            <Mascot
              name={isFriendship ? '36_high_five' : '16_relationships_hug'}
              size={72}
              eager
            />
          </div>
        </div>
      </header>

      {/* 2. Compact Anniversary Banner with Partner Avatars & Progress Bar (opens Milestones Modal) */}
      <article
        className={`relationship-anniv-banner sketch-card ${
          anniversary.isToday ? 'relationship-anniv-banner--today' : ''
        }`}
        role="button"
        tabIndex={0}
        onClick={() => {
          telegramService.hapticImpact('light');
          setIsMilestonesOpen(true);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            telegramService.hapticImpact('light');
            setIsMilestonesOpen(true);
          }
        }}
        aria-label={
          anniversary.isToday
            ? `Сегодня годовщина: ${anniversary.yearsTogether} ${yearsLabel}. Открыть вехи.`
            : `До следующей годовщины (${anniversary.yearsTogether} ${yearsLabel}) осталось ${anniversary.daysUntil} ${daysLabel}. Открыть вехи.`
        }
      >
        {/* Top Row: Symmetric 3-Column Couple Row (Avatar — Names & Date — Avatar) */}
        <div className="relationship-anniv-banner__couple-row">
          <Avatar
            src={profile?.user?.avatarUrl}
            name={userName}
            size="md"
            className="relationship-anniv-banner__avatar"
          />

          <div className="relationship-anniv-banner__couple-info">
            <div className="relationship-anniv-banner__names">
              <span className="relationship-anniv-banner__name">{userName}</span>
              <span className="relationship-anniv-banner__name-mark" aria-hidden="true">
                {mark}
              </span>
              <span className="relationship-anniv-banner__name">{partnerName}</span>
            </div>
            <span className="relationship-anniv-banner__since">
              {isFriendship ? 'Дружим с ' : 'Вместе с '}
              {formattedStartDate}
            </span>
          </div>

          <Avatar
            src={profile?.partner?.avatarUrl}
            name={partnerName}
            size="md"
            className="relationship-anniv-banner__avatar"
          />
        </div>

        <div className="relationship-anniv-banner__divider" aria-hidden="true" />

        {/* Bottom Block: Countdown + HomePage-style Thin Gradient Progress Bar */}
        <div className="relationship-anniv-banner__anniv-block">
          <div className="relationship-anniv-banner__headline-row">
            <div className="relationship-anniv-banner__headline">
              <span className="relationship-anniv-banner__label">
                {anniversary.isToday
                  ? isFriendship
                    ? 'Годовщина дружбы сегодня!'
                    : 'Наша годовщина сегодня!'
                  : 'До нашей следующей годовщины'}
              </span>
              <div className="relationship-anniv-banner__value-row">
                <span className="relationship-anniv-banner__days">
                  {anniversary.isToday
                    ? `${anniversary.yearsTogether} ${yearsLabel}!`
                    : `${anniversary.daysUntil} ${daysLabel}`}
                </span>
                <span className="relationship-anniv-banner__meta">
                  {anniversary.formattedAnniversaryDate}
                </span>
              </div>
            </div>

            <span className="relationship-anniv-banner__chevron" aria-hidden="true">
              <Icon name="chevron-right" size={18} />
            </span>
          </div>

          <div className="relationship-anniv-banner__progress-wrap">
            <AnniversaryProgressBar
              progressPercent={anniversary.progressPercent}
              daysUntil={anniversary.daysUntil}
              isToday={anniversary.isToday}
              yearsTogether={anniversary.yearsTogether}
              hideCaption
            />
            <div className="relationship-anniv-banner__milestones-row">
              <span>
                {prevYears} {prevYearsLabel}
              </span>
              <span className="relationship-anniv-banner__milestone-next">
                {anniversary.yearsTogether} {yearsLabel}
              </span>
            </div>
          </div>
        </div>
      </article>

      {/* 2.5. Split Interactive Stats Strip: N Dates -> /dates | M Photos -> Album (or /dates if 0) */}
      <div
        className="relationship-dates-stats sketch-card"
        role="group"
        aria-label={isFriendship ? 'Статистика встреч и фотографий' : 'Статистика свиданий и фотографий'}
      >
        <button
          type="button"
          className="relationship-dates-stats__btn relationship-dates-stats__btn--dates"
          onClick={() => {
            telegramService.hapticImpact('light');
            navigate('/dates');
          }}
          aria-label={`${datesStats.heldDatesCount} ${heldDatesWord}. Перейти в дневник ${
            isFriendship ? 'встреч' : 'свиданий'
          }.`}
        >
          <Icon name="calendar" size={15} className="relationship-dates-stats__icon" />
          <span className="relationship-dates-stats__val">{datesStats.heldDatesCount}</span>
          <span className="relationship-dates-stats__lbl">{heldDatesWord}</span>
          <Icon name="chevron-right" size={14} className="relationship-dates-stats__chevron" />
        </button>

        <span className="relationship-dates-stats__divider" aria-hidden="true" />

        <button
          type="button"
          className="relationship-dates-stats__btn relationship-dates-stats__btn--photos"
          onClick={() => {
            telegramService.hapticImpact('light');
            if (datesStats.totalPhotosCount > 0) {
              setIsAlbumModalOpen(true);
            } else {
              navigate('/dates');
            }
          }}
          aria-label={
            datesStats.totalPhotosCount > 0
              ? `${datesStats.totalPhotosCount} ${photosWord}. Открыть фотоальбом.`
              : `0 ${photosWord}. Перейти в дневник ${
                  isFriendship ? 'встреч' : 'свиданий'
                }, чтобы добавить первое фото.`
          }
        >
          <Icon name="camera" size={15} className="relationship-dates-stats__icon" />
          <span className="relationship-dates-stats__val">{datesStats.totalPhotosCount}</span>
          <span className="relationship-dates-stats__lbl">{photosWord}</span>
          <Icon name="chevron-right" size={14} className="relationship-dates-stats__chevron" />
        </button>
      </div>

      {/* 3. Memorable Dates Timeline */}
      <section className="relationship-page__dates-section" aria-label="Памятные даты">
        <div className="relationship-page__dates-header">
          <div className="relationship-page__dates-title-wrap">
            <h2 className="relationship-page__section-title">Памятные даты</h2>
            <span className="relationship-page__count-badge">{memorableDates.length}</span>
          </div>
        </div>

        <MemorableDatesList
          dates={memorableDates}
          onSelect={handleSelectDate}
          onEdit={handleEditDate}
          onDelete={handleDeleteDate}
        />
      </section>

      {/* Floating Action Button directly above BottomNav */}
      <BottomActionButton
        variant="floating"
        visible={!anyOverlayOpen}
        label="Добавить памятную дату"
        onClick={() => {
          setEditingDate(null);
          setIsCreateModalOpen(true);
        }}
        iconName="plus"
        ariaLabel="Добавить памятную дату"
      />

      {/* Modals & Dialogs */}
      <RelationshipMilestonesModal
        isOpen={isMilestonesOpen}
        onClose={() => setIsMilestonesOpen(false)}
        startDate={startDate}
        onAddMemorableDate={() => {
          setEditingDate(null);
          setIsCreateModalOpen(true);
        }}
      />

      <MemorableDateDetailModal
        isOpen={Boolean(selectedDate)}
        onClose={() => setSelectedDate(null)}
        memorableDate={selectedDate}
        onEdit={handleEditDate}
        onDelete={handleDeleteDate}
        onOpenLightbox={handleOpenLightbox}
      />

      <CreateEditMemorableDateModal
        isOpen={isCreateModalOpen}
        onClose={() => {
          setIsCreateModalOpen(false);
          setEditingDate(null);
        }}
        onSubmit={handleCreateOrEditSubmit}
        initialDate={editingDate}
      />

      <DeleteMemorableDateDialog
        isOpen={Boolean(deletingDate)}
        onClose={() => setDeletingDate(null)}
        onConfirm={handleDeleteConfirm}
        targetDate={deletingDate}
      />

      <AllDatesAlbumModal
        isOpen={isAlbumModalOpen}
        onClose={() => setIsAlbumModalOpen(false)}
        memories={dateMemories}
        onOpenPhotoLightbox={handleOpenLightbox}
      />

      {lightboxState && (
        <PhotoLightbox
          isOpen
          photos={lightboxState.photos}
          currentIndex={lightboxState.index}
          onIndexChange={(nextIndex) =>
            setLightboxState((prev) => (prev ? { ...prev, index: nextIndex } : null))
          }
          onClose={() => setLightboxState(null)}
        />
      )}
    </div>
  );
}
