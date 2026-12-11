/** The three sample requests on the paste screen. Shared, like the contract. */
export interface Sample {
  id: "vague" | "bakery" | "tuition";
  name: string;
  text: string;
}

export const SAMPLES: Sample[] = [
  {
    id: "vague",
    name: "Five vague words",
    text: "Build a modern website quickly",
  },
  {
    id: "bakery",
    name: "Bakery chat message",
    text: "Hi! Need a website for my bakery Sweet Crumbs. About 5 pages, with online ordering. Make it simple and modern like the big cafe chains. I'll send the photos. Need it before Diwali, budget is flexible.",
  },
  {
    id: "tuition",
    name: "Tuition centre email",
    text: "Hello, we run a small tuition centre in Chennai. We need a simple website with a timetable page and a contact form. No login needed. Maybe a blog later. Our budget is around 15,000 rupees and we want it ASAP. We don't have a logo yet.",
  },
];
