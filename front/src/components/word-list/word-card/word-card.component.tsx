import React, { FC } from 'react';
import { Word } from '@/src/shared/lib/models/word.model';
import Ellipse from '../../ellipse';
import parse from 'html-react-parser';
import Link from 'next/link';

const WordCard: FC<Word> = ({ word, wordWithAccent, description, examples }) => (
  <div className="lg:grid lg:grid-cols-[416px_1fr] md:text-xl border-b border-greySecondary last:border-b-0 pb-6">
    <h2 className="text-greenPrimary md:text-3xl text-xl block md:inline">
      {wordWithAccent || word}&nbsp;&mdash;&nbsp;
    </h2>
    <p className="block md:inline">{description}</p>
    {examples.map((example, index) => (
      <div key={`${example.tale.id}-${index}`} className="bg-paper mt-4 md:p-6 p-3 flex flex-col gap-2 rounded-[20px] lg:w-[480px] w-full justify-self-end lg:col-start-2">
        <span className="font-druzhok lg:text-3xl text-2xl text-greenDeep block">пример</span>
        <div>{parse(example.exampleText)}</div>
        <div className="flex justify-end">
          <Link href={`/search/tale/${example.tale.slug}`}>
            <Ellipse variant="flat">{`#${example.tale.name}`}</Ellipse>
          </Link>
        </div>
      </div>
    ))}
  </div>
);

export default WordCard;
