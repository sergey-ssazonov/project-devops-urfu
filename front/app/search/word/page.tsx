import SearchWidget from '@/src/components/search-widget';
import { WordListInfinite } from '@/src/components/word-list';
import { wordService } from '@/src/shared/lib/services/word.service';

type TSearchWordPageProps = {
  searchParams: { search?: string; letter?: string; taleId?: string };
};

export default async function SearchWordPage({
  searchParams,
}: TSearchWordPageProps) {
  const search = searchParams.search ?? '';
  const limit = 10;

  const { data, count } = await wordService.getWords({
    search,
    page: 1,
    limit,
  });

  return (
    <>
      <SearchWidget placeholder="Поиск по слову" debounceEnabled />
      {process.env.EXPORT_FUNCTION_URL && (
        <p className="my-4 text-center">
          <a className="underline" href={`/api/words/export?${new URLSearchParams({ search })}`}>
            Скачать CSV (до 100 слов)
          </a>
        </p>
      )}
      <WordListInfinite
        initialItems={data}
        initialCount={count}
        limit={limit}
        variant="trasparent"
      />
    </>
  );
}
