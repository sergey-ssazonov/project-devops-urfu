'use client';

import { TQueryParams, useQueryParamsUpdate } from '@/src/shared/lib/hooks/use-query-params-update';
import { SearchOutlined } from '@ant-design/icons';
import { Button, Input } from 'antd';
import { useSearchParams } from 'next/navigation';
import React, { FC, useEffect, useState } from 'react';

type TSearchWidgetProps = {
  placeholder: string;
  onClickSearch?: () => void;
  debounceEnabled?: boolean;
  shouldRedirect?: boolean;
  withFirstLetter?: boolean;
};

const SearchWidget: FC<TSearchWidgetProps> = ({ placeholder, debounceEnabled, shouldRedirect, withFirstLetter }) => {
  const searchParams = useSearchParams();
  const searchWordParam = searchParams.get('search') ?? '';
  const [query, setQuery] = useState(searchWordParam);
  const [focused, setFocused] = useState(false);
  const updateQuery = useQueryParamsUpdate();

  useEffect(() => {
    setQuery(searchWordParam);
  }, [searchWordParam]);

  useEffect(() => {
    // Cancel the previous input's timer when URL state changes. A separate stale
    // debounced value used to overwrite a submitted search with an empty string.
    if (!debounceEnabled || query === searchWordParam) return;
    const timer = setTimeout(() => {
      const params: TQueryParams = { search: query };
      if (withFirstLetter) params.letter = query[0] || null;
      updateQuery({ params });
    }, 500);
    return () => clearTimeout(timer);
  }, [query, searchWordParam, debounceEnabled, withFirstLetter, updateQuery]);

  const handleSearch = () => {
    const params: TQueryParams = { search: query };
    if (withFirstLetter) params.letter = query[0] || null;
    // Apply search and letter together so one navigation cannot discard the other.
    updateQuery({ params, pathname: shouldRedirect ? '/search/word' : undefined });
    setFocused(false);
  };

  return (
    <div className="flex w-full lg:w-[615px] mx-auto">
      <Input
        value={query}
        placeholder={placeholder}
        suffix={query.length > 0 ? null : <SearchOutlined />}
        allowClear
        size="large"
        onChange={event => setQuery(event.target.value)}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onPressEnter={handleSearch}
        className="transition-all duration-300 flex-1"
      />
      <Button
        size="large"
        type="primary"
        onClick={handleSearch}
        className={`ml-2 transition-all duration-300 ${focused ? 'translate-x-0 opacity-100' : 'translate-x-full opacity-0 none'} md:translate-x-0 md:opacity-100 md:block block`}
      >
        Найти
      </Button>
    </div>
  );
};

export default SearchWidget;
