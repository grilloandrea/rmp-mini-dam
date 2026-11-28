import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { STATUS_FILTERS, type StatusFilter, type TagsResponse } from '../../../core/models';

@Component({
  selector: 'app-filter-bar',
  templateUrl: './filter-bar.component.html',
  styleUrl: './filter-bar.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FilterBarComponent {
  readonly status = input.required<StatusFilter>();
  readonly tag = input('');
  readonly search = input('');
  readonly tags = input.required<TagsResponse>();

  readonly statusChange = output<StatusFilter>();
  readonly tagChange = output<string>();
  readonly searchChange = output<string>();
  readonly resetFilters = output<void>();

  protected readonly statusFilters = STATUS_FILTERS;
  protected readonly tagCount = computed(
    () => this.tags().colors.length + this.tags().garments.length + this.tags().backgrounds.length,
  );
  protected readonly hasFilters = computed(
    () => this.status() !== 'ALL' || this.tag().length > 0 || this.search().trim().length > 0,
  );

  onTagChange(event: Event): void {
    this.tagChange.emit((event.target as HTMLSelectElement).value);
  }

  onSearchInput(event: Event): void {
    this.searchChange.emit((event.target as HTMLInputElement).value);
  }
}
