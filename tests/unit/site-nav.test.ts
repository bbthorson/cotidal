import { describe, expect, it } from 'vitest';
import { afterQuestions, passesQuestions, questionsFrom, togetherHref } from '@/lib/site-nav';

const at = (search: string) => new URLSearchParams(search);

describe('the questions, on the way to something', () => {
  it('keep who is on the map, and the type they were looking at', () => {
    expect(questionsFrom(at('with=deep.test&type=wine&q=x'))).toBe('/questions?with=deep.test&type=wine');
    expect(afterQuestions(at('table=deep.test,surf.test'))).toBe('/?table=deep.test%2Csurf.test');
    expect(afterQuestions(at('type=wine'))).toBeNull();
  });

  it('are passed by with a coordinate only on the way to a drink or a menu', () => {
    expect(passesQuestions(at('drink=negroni'))).toBe(true);
    expect(passesQuestions(at('venue=174rich.test&with=deep.test'))).toBe(true);
    expect(passesQuestions(at('with=deep.test&type=wine'))).toBe(false);
  });
});

it('the list for you and a friend, or several, asks two questions of someone new', () => {
  expect(togetherHref(['deep.test'], 'Wine')).toBe('/?with=deep.test&type=wine&guess=1');
  expect(togetherHref(['deep.test', 'surf.test'])).toBe('/?table=deep.test%2Csurf.test&guess=1');
});
