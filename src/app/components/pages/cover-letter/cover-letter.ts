import {
  ChangeDetectionStrategy,
  Component,
  OnDestroy,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { Meta } from '@angular/platform-browser';
import { ThemeService } from '../../../services/theme.service';
import {
  LETTER_BLOCKS,
  buildLetterModel,
  countWords,
  defaultProjectIds,
  letterBody,
  toMarkdown,
  toPlainText,
  letterFileName,
  orderedExperienceIds,
  type LetterBlockId,
  type LetterInput,
} from './letter-format';
import { LETTER_EXPERIENCE, LETTER_PROJECTS } from './letter-data';
import { JD_KEYWORDS, matchJobDescription, matchReason } from './jd-matcher';
import {
  clearDraft,
  createDefaultDraft,
  loadDraft,
  saveDraft,
  type CoverLetterDraft,
} from './draft-store';

/**
 * `/cover-letter` — an unlisted personal cover-letter builder (noindex, no nav links anywhere).
 *
 * Three layers, deliberately separated so each can be tested on its own:
 * - `letter-data.ts` reads the canonical English bundles (`en.json`, `projects.ts`) — the builder
 *   never holds a second copy of the CV wording;
 * - `jd-matcher.ts` scores a pasted job description against a fixed keyword table and recommends
 *   an emphasis plus projects;
 * - `letter-format.ts` turns the builder state into one model that the preview, the clipboard, the
 *   downloads and the print view all render from.
 *
 * Everything is deterministic: no model calls, no randomness, and the same inputs always produce
 * the same letter.
 */
@Component({
  selector: 'app-cover-letter',
  standalone: true,
  templateUrl: './cover-letter.html',
  styleUrl: './cover-letter.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CoverLetter implements OnDestroy {
  public readonly themeService = inject(ThemeService);

  private readonly meta = inject(Meta);
  private readonly storage = typeof window !== 'undefined' ? window.localStorage : null;

  readonly blocks = LETTER_BLOCKS;
  readonly experience = LETTER_EXPERIENCE;
  readonly projects = LETTER_PROJECTS;
  readonly keywords = JD_KEYWORDS;

  // ---- builder state (persisted) -------------------------------------------
  readonly companyName = signal('');
  readonly roleTitle = signal('');
  readonly hiringManager = signal('');
  readonly customHook = signal('');
  readonly timezoneOverlap = signal('');
  readonly phone = signal('');
  readonly jobDescription = signal('');
  readonly activeBlocks = signal<LetterBlockId[]>([
    'experience',
    'projects',
    'craft',
    'availability',
  ]);
  readonly experienceIds = signal<string[]>([]);
  readonly projectIds = signal<string[]>([]);

  // ---- transient UI state --------------------------------------------------
  readonly copied = signal(false);
  readonly droppedFile = signal<string | null>(null);
  readonly dropError = signal<string | null>(null);
  readonly isDragging = signal(false);
  readonly draggedBlock = signal<LetterBlockId | null>(null);
  readonly dragOverBlock = signal<LetterBlockId | null>(null);

  // ---- derived -------------------------------------------------------------
  readonly match = computed(() =>
    matchJobDescription(this.jobDescription(), this.roleTitle(), this.companyName()),
  );

  private readonly input = computed<LetterInput>(() => ({
    companyName: this.companyName(),
    roleTitle: this.roleTitle(),
    hiringManager: this.hiringManager(),
    customHook: this.customHook(),
    timezoneOverlap: this.timezoneOverlap(),
    phone: this.phone(),
    blocks: this.activeBlocks(),
    experienceIds: this.experienceIds(),
    projectIds: this.projectIds(),
  }));

  readonly letter = computed(() => buildLetterModel(this.input(), this.match()));
  readonly plainText = computed(() => toPlainText(this.letter()));
  readonly markdown = computed(() => toMarkdown(this.letter()));
  readonly wordCount = computed(() => countWords(letterBody(this.letter())));
  readonly hookIsSuggestion = computed(() => !this.customHook().trim());
  readonly suggestedExperience = computed(() => orderedExperienceIds(this.match()));
  readonly matchedCount = computed(() => this.match().matched.length);

  /** Blocks that are not on the letter yet, in canonical order. */
  readonly availableBlocks = computed(() =>
    this.blocks.filter((block) => !this.activeBlocks().includes(block.id)),
  );

  blockTitle(id: LetterBlockId): string {
    return LETTER_BLOCKS.find((block) => block.id === id)?.title ?? id;
  }

  blockHint(id: LetterBlockId): string {
    return LETTER_BLOCKS.find((block) => block.id === id)?.hint ?? '';
  }

  constructor() {
    this.restore(loadDraft(this.storage));
    // The tag lives exactly as long as this route does: leaving the page removes it again, so a
    // client-side navigation can never leave another page de-indexed.
    this.meta.updateTag({ name: 'robots', content: 'noindex, nofollow' });

    // Persist on every state change. Effects only read signals here, so there is no write loop.
    effect(() => {
      saveDraft(this.storage, this.currentDraft());
    });
  }

  ngOnDestroy(): void {
    this.meta.removeTag('name="robots"');
  }

  // ---- draft plumbing ------------------------------------------------------
  private currentDraft(): CoverLetterDraft {
    return {
      version: 1,
      companyName: this.companyName(),
      roleTitle: this.roleTitle(),
      hiringManager: this.hiringManager(),
      customHook: this.customHook(),
      timezoneOverlap: this.timezoneOverlap(),
      phone: this.phone(),
      jobDescription: this.jobDescription(),
      blocks: this.activeBlocks(),
      experienceIds: this.experienceIds(),
      projectIds: this.projectIds(),
    };
  }

  private restore(draft: CoverLetterDraft): void {
    this.companyName.set(draft.companyName);
    this.roleTitle.set(draft.roleTitle);
    this.hiringManager.set(draft.hiringManager);
    this.customHook.set(draft.customHook);
    this.timezoneOverlap.set(draft.timezoneOverlap);
    this.phone.set(draft.phone);
    this.jobDescription.set(draft.jobDescription);
    this.activeBlocks.set(draft.blocks);
    this.experienceIds.set(draft.experienceIds);
    this.projectIds.set(draft.projectIds);

    // A first visit starts from a complete letter: the current role plus the two flagship
    // applications. Pasted descriptions then replace this with the matcher's recommendation.
    if (!draft.experienceIds.length) this.experienceIds.set(orderedExperienceIds(this.match()));
    if (!draft.projectIds.length) this.projectIds.set(defaultProjectIds());
  }

  resetDraft(): void {
    clearDraft(this.storage);
    this.restore(createDefaultDraft());
    this.copied.set(false);
    this.droppedFile.set(null);
    this.dropError.set(null);
    this.applyRecommendation(false);
  }

  // ---- inputs --------------------------------------------------------------
  private text(event: Event): string {
    return (event.target as HTMLInputElement | HTMLTextAreaElement).value;
  }

  onCompanyInput(event: Event): void {
    this.companyName.set(this.text(event));
  }

  onRoleInput(event: Event): void {
    this.roleTitle.set(this.text(event));
  }

  onManagerInput(event: Event): void {
    this.hiringManager.set(this.text(event));
  }

  onHookInput(event: Event): void {
    this.customHook.set(this.text(event));
  }

  onTimezoneInput(event: Event): void {
    this.timezoneOverlap.set(this.text(event));
  }

  onPhoneInput(event: Event): void {
    this.phone.set(this.text(event));
  }

  /** Pasting or typing a description immediately re-runs the matcher and re-selects the blocks. */
  onJobDescriptionInput(event: Event): void {
    this.jobDescription.set(this.text(event));
    this.applyRecommendation(true);
  }

  /** Keeps the writer's manual picks when the matcher has nothing to say. */
  private applyRecommendation(overwrite: boolean): void {
    const match = matchJobDescription(this.jobDescription(), this.roleTitle(), this.companyName());
    if (!match.matched.length) return;
    // Two roles and two projects: a letter argues a case, it does not list a CV.
    if (overwrite || !this.experienceIds().length) {
      this.experienceIds.set(orderedExperienceIds(match));
    }
    if (overwrite || !this.projectIds().length) this.projectIds.set(match.projects);
  }

  /** Manual re-apply, for after editing the role or company. */
  applyMatch(): void {
    this.experienceIds.set(orderedExperienceIds(this.match()));
    this.projectIds.set(this.match().projects);
  }

  // ---- file drop -----------------------------------------------------------
  onDragOver(event: DragEvent): void {
    event.preventDefault();
    this.isDragging.set(true);
  }

  onDragLeave(): void {
    this.isDragging.set(false);
  }

  async onDrop(event: DragEvent): Promise<void> {
    event.preventDefault();
    this.isDragging.set(false);
    const file = event.dataTransfer?.files?.[0];
    if (!file) return;
    await this.readDescriptionFile(file);
  }

  async onFileInput(event: Event): Promise<void> {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (file) await this.readDescriptionFile(file);
  }

  private async readDescriptionFile(file: File): Promise<void> {
    const name = file.name.toLowerCase();
    if (!name.endsWith('.txt') && !name.endsWith('.md')) {
      this.dropError.set('Only .txt and .md files are accepted — paste the text instead.');
      this.droppedFile.set(null);
      return;
    }
    try {
      const text = await file.text();
      this.dropError.set(null);
      this.droppedFile.set(file.name);
      this.jobDescription.set(text);
      this.applyRecommendation(true);
    } catch {
      this.dropError.set('That file could not be read — paste the text instead.');
    }
  }

  // ---- block add / remove / reorder ---------------------------------------
  addBlock(id: LetterBlockId): void {
    if (this.activeBlocks().includes(id)) return;
    this.activeBlocks.set([...this.activeBlocks(), id]);
  }

  removeBlock(id: LetterBlockId): void {
    this.activeBlocks.set(this.activeBlocks().filter((block) => block !== id));
  }

  toggleBlock(id: LetterBlockId): void {
    if (this.activeBlocks().includes(id)) this.removeBlock(id);
    else this.addBlock(id);
  }

  moveBlock(id: LetterBlockId, direction: -1 | 1): void {
    const order = [...this.activeBlocks()];
    const index = order.indexOf(id);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= order.length) return;
    [order[index], order[target]] = [order[target], order[index]];
    this.activeBlocks.set(order);
  }

  moveBlockTo(id: LetterBlockId, targetIndex: number): void {
    const order = this.activeBlocks().filter((block) => block !== id);
    const clamped = Math.max(0, Math.min(targetIndex, order.length));
    order.splice(clamped, 0, id);
    this.activeBlocks.set(order);
  }

  // ---- experience / project selection -------------------------------------
  toggleExperience(id: string): void {
    const current = this.experienceIds();
    this.experienceIds.set(
      current.includes(id) ? current.filter((entry) => entry !== id) : [...current, id],
    );
  }

  toggleProject(id: string): void {
    const current = this.projectIds();
    this.projectIds.set(
      current.includes(id) ? current.filter((entry) => entry !== id) : [...current, id],
    );
  }

  reasonForExperience(id: string): string[] {
    return matchReason(this.match().matched, { kind: 'experience', id });
  }

  reasonForProject(id: string): string[] {
    return matchReason(this.match().matched, { kind: 'project', id });
  }

  // ---- drag and drop -------------------------------------------------------
  onBlockDragStart(event: DragEvent, id: LetterBlockId): void {
    this.draggedBlock.set(id);
    event.dataTransfer?.setData('text/plain', id);
    if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
  }

  onBlockDragOver(event: DragEvent, id: LetterBlockId): void {
    event.preventDefault();
    this.dragOverBlock.set(id);
  }

  onBlockDrop(event: DragEvent, id: LetterBlockId): void {
    event.preventDefault();
    const dragged = this.draggedBlock();
    this.dragOverBlock.set(null);
    this.draggedBlock.set(null);
    if (!dragged || dragged === id) return;
    this.moveBlockTo(dragged, this.activeBlocks().indexOf(id));
  }

  onBlockDragEnd(): void {
    this.draggedBlock.set(null);
    this.dragOverBlock.set(null);
  }

  // ---- outputs -------------------------------------------------------------
  async copyPlainText(): Promise<void> {
    const text = this.plainText();
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      this.copyWithFallback(text);
    }
    this.copied.set(true);
    window.setTimeout(() => this.copied.set(false), 2000);
  }

  private copyWithFallback(text: string): void {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    document.execCommand('copy');
    document.body.removeChild(textarea);
  }

  download(extension: 'txt' | 'md'): void {
    const content = extension === 'md' ? this.markdown() : this.plainText();
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = letterFileName(this.letter(), extension);
    anchor.click();
    URL.revokeObjectURL(url);
  }

  print(): void {
    window.print();
  }
}
