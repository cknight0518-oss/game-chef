/* Small sample game for Piece 1: exercises the `pick` level type, storybook art, and helper pictures. */

export const GARDEN_SAMPLE_GAME = {
  id: "garden-sample",
  title: "Garden Explorers",
  hero: "🐞",
  theme: "meadow",
  mode: "boss-quest",
  targetAge: "4-5",
  stickers: ["🌻", "🦋", "🍓", "🐝", "🐞", "⭐"],
  phases: [
    {
      name: "Garden Animals",
      boss: { name: "Greedy Goat", show: "🐐" },
      levels: [
        {
          id: "legs",
          name: "How many legs?",
          goal: "Match familiar animals to their number of legs",
          type: "pick",
          teach: "Animals have different numbers of legs. A bird has 2. A dog has 4. A bug like an ant has 6.",
          tip: "Ask your child to count the legs out loud before tapping.",
          questions: [
            { ask: "How many legs does a ladybug have?", show: "🐞", answer: "6", wrong: ["2", "4", "8"], hint: "A ladybug is an insect—3 legs on each side.", why: "Ladybugs are insects, and insects have 6 legs." },
            { ask: "How many legs does a spider have?", show: "🕷️", answer: "8", wrong: ["2", "4", "6"], hint: "A spider has 4 legs on each side.", why: "Spiders have 8 legs. They aren't insects." },
            { ask: "How many legs does a dog have?", show: "🐕", answer: "4", wrong: ["2", "6", "8"], hint: "2 legs in front and 2 in back.", why: "Dogs walk on 4 legs." },
            { ask: "How many legs does a duck have?", show: "🦆", answer: "2", wrong: ["4", "6", "8"], hint: "Ducks are birds—just as many legs as you!", why: "Ducks are birds, and birds have 2 legs." },
            { ask: "How many legs does a snake have?", show: "🐍", answer: "0", wrong: ["2", "4", "6"], hint: "Think about how a snake slides on its belly.", why: "Snakes have no legs. They slide!" },
            { ask: "How many legs does an ant have?", show: "🐜", answer: "6", wrong: ["2", "4", "8"], hint: "An ant is an insect, just like a ladybug.", why: "Ants are insects, and insects have 6 legs." }
          ]
        },
        {
          id: "add-garden",
          name: "Garden Adding",
          goal: "Add small numbers up to 5 with picture helpers",
          type: "pick",
          teach: "Adding means putting groups together and counting them all.",
          tip: "Let your child point to each picture as they count.",
          questions: [
            { ask: "What is 2 plus 1?", show: "2 + 1", help: "🍓🍓 🍓", answer: "3", wrong: ["2", "4", "5"], hint: "Start with 2 berries, then count 1 more.", why: "2 and 1 more makes 3." },
            { ask: "What is 2 plus 2?", show: "2 + 2", help: "🌻🌻 🌻🌻", answer: "4", wrong: ["2", "3", "5"], hint: "Count the sunflowers in both groups.", why: "2 and 2 makes 4." },
            { ask: "What is 3 plus 1?", show: "3 + 1", help: "🐝🐝🐝 🐝", answer: "4", wrong: ["2", "3", "5"], hint: "Start at 3, then count 1 more bee.", why: "3 and 1 more makes 4." },
            { ask: "What is 3 plus 2?", show: "3 + 2", help: "🐞🐞🐞 🐞🐞", answer: "5", wrong: ["3", "4", "6"], hint: "Count all the ladybugs together.", why: "3 and 2 makes 5." },
            { ask: "What is 1 plus 1?", show: "1 + 1", help: "🦋 🦋", answer: "2", wrong: ["1", "3", "4"], hint: "Count both butterflies.", why: "1 and 1 makes 2." },
            { ask: "What is 4 plus 1?", show: "4 + 1", help: "🍓🍓🍓🍓 🍓", answer: "5", wrong: ["3", "4", "6"], hint: "Start at 4 and count 1 more berry.", why: "4 and 1 more makes 5." }
          ]
        }
      ]
    }
  ]
};
