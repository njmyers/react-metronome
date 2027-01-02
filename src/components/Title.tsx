import './title.sass';

/** Spreads the letters across the page. Screen readers get the whole word. */
export const Title = ({ text }: { text: string }) => (
  <h1 className="title" aria-label={text}>
    {[...text].map((letter, index) => (
      <span key={index} aria-hidden="true">
        {letter}
      </span>
    ))}
  </h1>
);
