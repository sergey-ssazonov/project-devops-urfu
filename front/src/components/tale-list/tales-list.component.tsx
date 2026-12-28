import { TTale } from '@/src/shared/lib/models/tale.model';
import React, { FC } from 'react';
import Link from 'next/link';
import { Button } from 'antd';
import { ArrowUpOutlined } from '@ant-design/icons';
import TaleCover from './tale-cover.component';

type TTalesListProps = {
  tales: TTale[];
  isPreview?: boolean;
  imageBaseUrl?: string;
};

const TalesList: FC<TTalesListProps> = ({ isPreview, tales, imageBaseUrl }) => {
  const visibleTales = isPreview ? tales.slice(0, 6) : tales;

  return (
    <div className="w-full">
      <div className="grid w-full grid-cols-2 md:grid-cols-3 ">
        {visibleTales.map((tale) => {
          const coverSlug = tale.slug === 'klyuch-zemli' ? 'klyuch-kamen' : tale.slug;
          const bucketImage = imageBaseUrl
            ? `${imageBaseUrl}/${encodeURIComponent(coverSlug)}.jpg`
            : undefined;
          const imageSrc = tale.taleImage?.link;

          return (
            <Link key={tale.slug} href={`/search/tale/${tale.slug}`}>
              <figure className="lg:p-6 p-4 border border-greySecondary hover:bg-greenSecondary hover:text-greenPrimary ">
                <div className="relative w-full aspect-[0.875] overflow-hidden">
                  <TaleCover
                    key={imageSrc ?? bucketImage}
                    name={tale.name}
                    imageSrc={imageSrc}
                    bucketImage={bucketImage}
                  />
                </div>
                <figcaption className="mt-4 md:text-xl font-semibold">
                  {tale.name}
                </figcaption>
              </figure>
            </Link>
          );
        })}
      </div>
      {isPreview && (
        <div className="mx-auto w-fit mt-4 md:mt-5 lg:mt-8">
          <Link href="/search/tale">
            <Button
              iconPosition="end"
              type="text"
              style={{ color: '#10790C' }}
              icon={
                <ArrowUpOutlined
                  style={{ color: '#10790C', transform: 'rotate(45deg)' }}
                />
              }
            >
              Все сказы
            </Button>
          </Link>
        </div>
      )}
    </div>
  );
};

export default TalesList;
