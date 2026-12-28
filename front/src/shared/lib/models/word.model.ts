import { TFiltersQuery, TPaginationQuery } from '../../types/api';
import { TTale } from './tale.model';

export type TGetWordsRequest = TFiltersQuery & TPaginationQuery;
export type TWordExample = {
  exampleText: string;
  tale: Pick<TTale, 'id' | 'name' | 'slug'>;
};
export type TWord = {
  id: string;
  word: string;
  wordWithAccent?: string | null;
  description: string;
  examples: TWordExample[];
};

export class Word implements TWord {
  id: string;
  word: string;
  wordWithAccent?: string | null;
  description: string;
  examples: TWordExample[];

  constructor(data: TWord) {
    this.id = data.id;
    this.word = data.word;
    this.wordWithAccent = data.wordWithAccent;
    this.description = data.description;
    this.examples = data.examples;
  }

  static fromServer(data: TWord): Word {
    return new Word(data);
  }
}
