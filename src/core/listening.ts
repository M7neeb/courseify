// Listening comprehension: English texts read aloud by the device, with questions as in an exam. Every question
// says in which line its answer is, so that the spot can be heard again. People, companies and numbers are made up.

import type { Level } from './drills.ts';
import { compareTyped } from './ownCards.ts';

export type ListeningKind = 'voicemail' | 'announcement' | 'conversation' | 'phone' | 'interview' | 'report' | 'talk' | 'discussion';

/** `at`: the line with the answer, counted from 0. */
export type ListeningQuestion =
  | { kind: 'pick'; ask: string; /** The right one first. */ options: readonly [string, string, string, string]; at: number }
  | { kind: 'true'; ask: string; answer: 'true' | 'false' | 'open'; at?: number }
  | { kind: 'gap'; ask: string; answers: readonly string[]; at: number };

export interface Listening {
  id: string;
  level: Level;
  kind: ListeningKind;
  title: string;
  /** Who speaks, by number. */
  people: readonly string[];
  lines: readonly (readonly [who: number, text: string])[];
  questions: readonly ListeningQuestion[];
}

export const LISTENING: readonly Listening[] = [
  {
    id: 'helpdesk', level: 1, kind: 'voicemail', title: 'A message from the help desk', people: ['Priya Shah'],
    lines: [
      [0, "Hello, this is a message for Daniel Weber. My name is Priya Shah and I'm calling from the IT help desk."],
      [0, "I'm calling about the laptop you brought in on Monday."],
      [0, 'The good news is that we could save all your files. The bad news is that the screen has to be replaced.'],
      [0, 'We have ordered a new one, and it should arrive on Thursday morning.'],
      [0, "That means you can pick up your laptop on Friday, any time after two o'clock."],
      [0, "We're in room 214 now, by the way, not in the basement any more."],
      [0, 'Please bring your staff card with you, because we need to scan it.'],
      [0, "If you need a computer before then, call us and we'll lend you one. Thanks, and goodbye."]
    ],
    questions: [
      { kind: 'pick', ask: 'What is wrong with the laptop?', options: ['The screen is broken.', 'The files are lost.', 'The battery is empty.', 'The keyboard does not work.'], at: 2 },
      { kind: 'pick', ask: 'When can Daniel pick it up?', options: ['On Friday afternoon', 'On Friday morning', 'On Thursday morning', 'On Monday'], at: 4 },
      { kind: 'gap', ask: 'The help desk is now in room ___.', answers: ['214', 'two one four', 'two fourteen'], at: 5 },
      { kind: 'gap', ask: 'Daniel has to bring his ___.', answers: ['staff card', 'card', 'ID card'], at: 6 },
      { kind: 'true', ask: 'Daniel can borrow another computer.', answer: 'true', at: 7 },
      { kind: 'true', ask: 'Daniel has to pay for the new screen.', answer: 'open' }
    ]
  },
  {
    id: 'station', level: 1, kind: 'announcement', title: 'At the station', people: ['Announcer'],
    lines: [
      [0, 'Good morning, ladies and gentlemen. The nine fifteen train to Manchester will leave from platform 6 today, not from platform 2.'],
      [0, 'This train has only five carriages today. There is no restaurant car, so please buy your food and drinks in the station.'],
      [0, 'The ten o five to Bristol is running about twenty minutes late because of a signal problem near Reading.'],
      [0, 'Passengers for Bristol can also take the coach from outside the main entrance. Your train ticket is valid on the coach.'],
      [0, 'And finally, a black backpack was found in the waiting room. If it is yours, please go to the information desk next to the ticket office.'],
      [0, 'Please never leave your bags alone. Thank you.']
    ],
    questions: [
      { kind: 'gap', ask: 'The train to Manchester leaves from platform ___.', answers: ['6', 'six'], at: 0 },
      { kind: 'pick', ask: 'What can passengers to Manchester not do today?', options: ['Buy food on the train', 'Take a bicycle with them', 'Reserve a seat', 'Change trains'], at: 1 },
      { kind: 'pick', ask: 'Why is the train to Bristol late?', options: ['There is a problem with a signal.', 'The driver is ill.', 'The train is too full.', 'The weather is bad.'], at: 2 },
      { kind: 'true', ask: 'Passengers to Bristol need a new ticket for the coach.', answer: 'false', at: 3 },
      { kind: 'gap', ask: 'A black ___ was found in the waiting room.', answers: ['backpack', 'bag', 'rucksack'], at: 4 },
      { kind: 'pick', ask: 'Where is the information desk?', options: ['Next to the ticket office', 'Outside the main entrance', 'In the waiting room', 'On platform 6'], at: 4 }
    ]
  },
  {
    id: 'first-day', level: 1, kind: 'conversation', title: 'The first day at work', people: ['Helen Brown', 'Tom'],
    lines: [
      [0, "Good morning, you must be Tom. I'm Helen Brown, I look after the trainees here."],
      [1, "Good morning, Ms Brown. I'm sorry, I'm a bit early."],
      [0, "That's never a problem! Did you find the building easily?"],
      [1, 'Yes, I came by bike. It only takes fifteen minutes.'],
      [0, "Great. I'll show you the workshop first, and then you'll meet your team. There are seven of us, so eight with you."],
      [1, 'And when do I start with real work?'],
      [0, 'The day after tomorrow. Tomorrow you have your safety training, and without it nobody may use the machines.'],
      [1, 'Do I need special clothes?'],
      [0, 'You get a jacket and gloves from us. But you have to buy the safety shoes yourself. We pay back up to eighty pounds, so keep the receipt.'],
      [1, 'Okay. And what about lunch?'],
      [0, "The canteen is open from twelve to two. On Fridays it's closed, because we finish at one."],
      [1, 'That sounds good.']
    ],
    questions: [
      { kind: 'pick', ask: 'How did Tom get to work?', options: ['By bike', 'By bus', 'On foot', 'By car'], at: 3 },
      { kind: 'gap', ask: 'With Tom the team has ___ people.', answers: ['8', 'eight'], at: 4 },
      { kind: 'pick', ask: 'What does Tom have to do before he may use the machines?', options: ['Do the safety training', 'Meet the whole team', 'Pass an exam at school', 'Buy a jacket'], at: 6 },
      { kind: 'pick', ask: 'What does Tom have to buy himself?', options: ['Safety shoes', 'Gloves', 'A jacket', 'A helmet'], at: 8 },
      { kind: 'true', ask: 'The canteen is open every working day.', answer: 'false', at: 10 },
      { kind: 'true', ask: 'Tom has worked in a factory before.', answer: 'open' }
    ]
  },
  {
    id: 'order', level: 1, kind: 'phone', title: 'The wrong delivery', people: ['Sarah', 'Jonas Lang'],
    lines: [
      [0, 'Northfield Tools, Sarah speaking. How can I help you?'],
      [1, 'Hello, this is Jonas Lang from Lang Electrics. I ordered ten rolls of cable last week, but you sent me ten boxes of light bulbs.'],
      [0, "Oh, I'm sorry about that. Could you give me the order number, please?"],
      [1, "Yes, it's seven, three, one, five."],
      [0, "Thank you, I see it here. It's our mistake. Somebody typed the wrong item number."],
      [1, "The problem is that we need the cable by Thursday. We're starting a big job in a school then."],
      [0, "I understand. I can send it by express today, and you'll have it tomorrow before noon. Of course we'll pay for the delivery."],
      [1, 'Good. And what should I do with the light bulbs?'],
      [0, "Just keep them. Sending them back costs more than they're worth."],
      [1, 'Oh, thank you. Could you send me an e-mail to confirm the delivery?'],
      [0, "Of course. You'll have it in five minutes."]
    ],
    questions: [
      { kind: 'pick', ask: 'What is the problem?', options: ['He got the wrong goods.', 'The goods are broken.', 'The delivery is late.', 'The bill is too high.'], at: 1 },
      { kind: 'gap', ask: 'The order number is ___.', answers: ['7315', '7 3 1 5', '7-3-1-5'], at: 3 },
      { kind: 'pick', ask: 'How did it happen?', options: ['Somebody typed a wrong number.', 'The driver mixed up two parcels.', 'Mr Lang ordered the wrong thing.', 'There was no cable left.'], at: 4 },
      { kind: 'pick', ask: 'When will the cable arrive?', options: ['The next day', 'On the same day', 'On Thursday', 'The week after'], at: 6 },
      { kind: 'true', ask: 'Mr Lang has to pay for the express delivery.', answer: 'false', at: 6 },
      { kind: 'pick', ask: 'What happens to the light bulbs?', options: ['Mr Lang can keep them.', 'Mr Lang has to send them back.', 'The driver collects them.', 'Mr Lang buys them.'], at: 8 }
    ]
  },
  {
    id: 'apprentice', level: 2, kind: 'interview', title: 'Training abroad', people: ['Host', 'Emma Clarke'],
    lines: [
      [0, 'Today I\'m talking to Emma Clarke. She is nineteen and is training as an electrician, but not in England. Emma, why did you go to Germany?'],
      [1, 'My grandmother lives near Cologne, so I already spoke some German. And I liked the idea of learning in a company and at a vocational school at the same time.'],
      [0, 'How is your week organised?'],
      [1, "I'm in the company for three and a half days, and for the rest of the week I'm at school. Some friends have their lessons in blocks of several weeks, but I prefer it this way."],
      [0, 'What was the hardest thing in the beginning?'],
      [1, 'Everybody thinks it was the technical side. But that was fine. It was the dialect! For the first month I understood about half of what my boss said.'],
      [0, 'And the money?'],
      [1, "You do get paid, which is great, but it isn't much in the first year. I share a flat with two other trainees, otherwise I couldn't afford to live in the city."],
      [0, 'What are your plans for afterwards?'],
      [1, "I'm not sure yet. I might come back to Britain, because electricians are needed everywhere. Or I might stay and open my own business one day."],
      [0, 'Would you recommend it?'],
      [1, 'Definitely. But learn the language before you go, and not only when you get there.']
    ],
    questions: [
      { kind: 'pick', ask: 'Why did Emma choose Germany?', options: ['She has family there and liked the kind of training.', 'She could not find a place in England.', 'Her company sent her there.', 'She wanted to earn more money.'], at: 1 },
      { kind: 'gap', ask: 'Emma spends ___ days a week in the company.', answers: ['three and a half', '3.5', '3 1/2', '3½'], at: 3 },
      { kind: 'pick', ask: 'What was most difficult at first?', options: ['Understanding her boss', 'The technical work', 'The exams at school', 'Finding friends'], at: 5 },
      { kind: 'pick', ask: 'Where does Emma live?', options: ['In a flat with other trainees', "At her grandmother's", 'In a flat of her own', "In her boss's house"], at: 7 },
      { kind: 'true', ask: 'Emma has decided to go back to Britain.', answer: 'false', at: 9 },
      { kind: 'true', ask: 'Emma has failed an exam.', answer: 'open' },
      { kind: 'pick', ask: 'What is her advice?', options: ['Learn the language before you go.', 'Save money first.', 'Finish school first.', 'Choose a small company.'], at: 11 }
    ]
  },
  {
    id: 'home-office', level: 2, kind: 'report', title: 'Empty desks', people: ['Reporter'],
    lines: [
      [0, 'When the software company Bluefin in Bristol closed its offices for repairs two years ago, everybody worked from home. It was meant to last for six weeks.'],
      [0, 'Today the offices are open again, but on most days only a third of the desks are used.'],
      [0, 'The staff like it that way. In a survey, eight out of ten said that they want to keep working from home at least three days a week.'],
      [0, 'The main reason is not that they can sleep longer. It is the time they save on the way to work, on average seventy minutes a day.'],
      [0, "But there is another side. New employees say that they find it hard to get to know their colleagues, and that they don't dare to ask simple questions online."],
      [0, 'The company has reacted. Everyone who is new now spends the first month in the office, together with an experienced colleague.'],
      [0, 'And on Tuesdays the whole team comes in. There is a free lunch, and no online meetings are allowed.'],
      [0, 'The boss, Karen Mills, is pleased with the result, but one thing worries her: the rent. The company pays for a building that is empty most of the time. So next year Bluefin will move to a smaller one.']
    ],
    questions: [
      { kind: 'pick', ask: 'Why did everybody work from home at first?', options: ['The offices were being repaired.', 'The staff had asked for it.', 'The rent was too high.', 'There were not enough desks.'], at: 0 },
      { kind: 'gap', ask: 'On most days only a ___ of the desks are used.', answers: ['third', '1/3', 'one third'], at: 1 },
      { kind: 'pick', ask: 'What do the staff like most about it?', options: ['They save the time for travelling.', 'They can sleep longer.', 'They have fewer meetings.', 'They get a free lunch.'], at: 3 },
      { kind: 'pick', ask: 'What is the problem for new employees?', options: ['They hardly get to know the others.', 'They have to work longer.', 'Their computers are too slow.', 'They have no desk of their own.'], at: 4 },
      { kind: 'true', ask: 'New employees spend their first month in the office.', answer: 'true', at: 5 },
      { kind: 'gap', ask: 'The whole team comes to the office on ___.', answers: ['Tuesdays', 'Tuesday', 'every Tuesday'], at: 6 },
      { kind: 'pick', ask: 'What will the company do next year?', options: ['Move to a smaller building', 'Close its offices for good', 'Look for more staff', 'Repair the offices again'], at: 7 }
    ]
  },
  {
    id: 'repair-cafe', level: 2, kind: 'talk', title: 'The repair café', people: ['Omar'],
    lines: [
      [0, 'Thanks for coming, everyone. My name is Omar, and I started the repair café in this town four years ago, because my own toaster broke.'],
      [0, "I went to three shops, and all of them told me the same: buy a new one, it's cheaper. In the end I opened it myself and found a loose wire. It took me ten minutes."],
      [0, "So this is how it works. Every second Saturday you can bring something that is broken. We don't repair it for you. We repair it with you."],
      [0, 'We have fourteen volunteers. Some are retired engineers, two are still at school, and our best person for clothes is a former nurse.'],
      [0, "It doesn't cost anything. There is a box for donations by the door, and you only pay for spare parts."],
      [0, 'Not everything can be saved, of course. Phones are the most difficult, because many of them are glued together.'],
      [0, "And there's one thing we don't touch: microwaves. They can be dangerous even when they are unplugged."],
      [0, "What we need now is not money, but space. The library gives us a room, but it's getting too small. So if you know a place, please talk to me."]
    ],
    questions: [
      { kind: 'pick', ask: 'How did Omar get the idea?', options: ['No shop wanted to repair his toaster.', 'He had lost his job.', 'He had seen it in another town.', 'A nurse asked him for help.'], at: 1 },
      { kind: 'gap', ask: 'The café is open every second ___.', answers: ['Saturday'], at: 2 },
      { kind: 'pick', ask: 'What happens at the café?', options: ['Visitors repair their things together with volunteers.', 'Visitors leave their things and collect them later.', 'Visitors can buy used things.', 'Visitors take a course in electronics.'], at: 2 },
      { kind: 'true', ask: 'Visitors have to pay to get in.', answer: 'false', at: 4 },
      { kind: 'pick', ask: 'Why are phones difficult?', options: ['Their parts are glued together.', 'Spare parts are too expensive.', 'The screens break easily.', 'Nobody knows how they work.'], at: 5 },
      { kind: 'pick', ask: 'What do they never repair?', options: ['Microwaves', 'Toasters', 'Phones', 'Clothes'], at: 6 },
      { kind: 'pick', ask: 'What does the café need most?', options: ['A larger room', 'More money', 'More volunteers', 'Better tools'], at: 7 }
    ]
  },
  {
    id: 'phishing', level: 2, kind: 'talk', title: 'An e-mail from the bank', people: ['Lucy'],
    lines: [
      [0, "Good afternoon. I'm Lucy from the security team, and I'd like to show you an e-mail that fooled eleven people in this building last month."],
      [0, "It looked like a message from our own bank. The logo was right, the name was right, and there wasn't a single spelling mistake."],
      [0, 'It said that the account would be blocked on the same evening. That is the first warning sign: somebody wants you to hurry.'],
      [0, 'The second one was the address. If you moved the mouse over the link, you could see that it led to a completely different website.'],
      [0, 'Luckily nobody lost any money, because one colleague called us after only five minutes. That phone call was worth more than any program we have.'],
      [0, "So here are the rules. Don't click on links in messages about money or passwords. Type the address yourself."],
      [0, "And don't be embarrassed. If you clicked on something, tell us at once. We only have a problem when we hear about it three days later."],
      [0, "One more thing: from time to time we will send you fake messages to test you. The first one is coming before Easter, but I won't tell you when."]
    ],
    questions: [
      { kind: 'gap', ask: '___ people believed the e-mail.', answers: ['11', 'eleven'], at: 0 },
      { kind: 'true', ask: 'The e-mail was full of spelling mistakes.', answer: 'false', at: 1 },
      { kind: 'pick', ask: 'What was the first warning sign?', options: ['It put people under time pressure.', 'The logo was wrong.', 'It came from an unknown bank.', 'It asked for a phone number.'], at: 2 },
      { kind: 'pick', ask: 'How could you see that the link was wrong?', options: ['By moving the mouse over it', 'By calling the bank', 'By clicking on it', 'By looking at the logo'], at: 3 },
      { kind: 'pick', ask: 'Why did nobody lose any money?', options: ['A colleague reported it quickly.', 'A program stopped the e-mail.', 'The bank had blocked the account.', 'Nobody clicked on the link.'], at: 4 },
      { kind: 'pick', ask: 'What should you do if you have clicked on such a link?', options: ['Tell the security team at once', 'Wait for three days', 'Delete the e-mail', 'Change your computer'], at: 6 },
      { kind: 'true', ask: 'The company will send its staff fake messages.', answer: 'true', at: 7 }
    ]
  },
  {
    id: 'four-days', level: 3, kind: 'discussion', title: 'Four days a week', people: ['Host', 'Mark Ellis', 'Nina Roth'],
    lines: [
      [0, 'Four days of work, three days off, the same pay. Mark Ellis, you have tried it in your printing company for half a year. What happened?'],
      [1, 'To be honest, I expected a disaster. We have machines that have to run. But our output fell by only two per cent, and the number of sick days went down by almost a third.'],
      [0, 'Dr Roth, does that surprise you as an economist?'],
      [2, 'Not really. People get less done in the eighth hour than in the first. What I would warn against is drawing general conclusions. A printing company is not a hospital.'],
      [1, "That's fair. And we had to change a lot. We split the staff into two groups, so that somebody is here from Monday to Friday, and meetings are now twenty minutes long instead of an hour."],
      [2, "That's exactly the point which is often forgotten. In care or in retail there is no meeting you could make shorter. There you would need more staff, and at the moment you can't find them."],
      [0, 'So is it only something for people in certain jobs?'],
      [2, 'The danger is that it becomes a privilege. Those who already have the better jobs get more free time as well, and the others look on.'],
      [1, 'I see it differently. If work in a trade becomes more attractive, more young people will apply. We had three times as many applications this year.'],
      [0, 'Will you keep it, then?'],
      [1, "Yes, but not because I'm generous. If I went back now, half of my best people would leave."]
    ],
    questions: [
      { kind: 'pick', ask: 'What did Mark Ellis expect before he tried it?', options: ['That it would fail', 'That it would save money', 'That his staff would refuse', 'That output would rise'], at: 1 },
      { kind: 'gap', ask: 'The output fell by ___ per cent.', answers: ['2', 'two'], at: 1 },
      { kind: 'pick', ask: 'What does Dr Roth warn against?', options: ['Applying the result to every kind of work', 'Paying people the same for less work', 'Letting machines run at night', 'Trusting sick notes'], at: 3 },
      { kind: 'pick', ask: 'How does the company stay open for five days?', options: ['The staff work in two groups.', 'It has hired more people.', 'The machines run without staff.', 'The boss works alone on Fridays.'], at: 4 },
      { kind: 'pick', ask: 'Which danger does Dr Roth see?', options: ['The gap between good and bad jobs could grow.', 'Companies could go bankrupt.', 'People could get a second job.', 'Young people could become lazy.'], at: 7 },
      { kind: 'pick', ask: 'Why does Mark Ellis keep the four-day week?', options: ['He would lose good staff without it.', 'He wants to be generous.', 'The law demands it.', 'It has doubled his profit.'], at: 10 },
      { kind: 'true', ask: 'The staff earn less than before.', answer: 'false', at: 0 }
    ]
  },
  {
    id: 'right-to-repair', level: 3, kind: 'report', title: 'The tractor that would not start', people: ['Reporter', 'Jill Harper'],
    lines: [
      [0, "When Jill Harper's tractor stopped in the middle of the harvest, she knew at once what was wrong. A sensor had failed, a part for thirty pounds."],
      [1, 'I had the new sensor in my hand within an hour, and I put it in myself. And the tractor still refused to start.'],
      [0, 'The reason was the software. The machine only accepts a new part after a technician from the manufacturer has unlocked it. The nearest one was two days away.'],
      [1, 'Two days! In that time I could have brought in the whole field. And then it rained for a week.'],
      [0, 'Stories like this one have turned a technical question into a political one. Whoever buys a machine, campaigners say, must also be allowed to repair it.'],
      [0, 'The manufacturers disagree. They argue that changes to the software can be dangerous, and that they are the ones who are blamed if something goes wrong.'],
      [0, 'There may be another motive, however. For some companies, service and spare parts bring in more profit than the machines themselves.'],
      [0, 'New laws could force producers to sell spare parts and to publish repair instructions. How strict they will be is still open.'],
      [1, "I don't want to build my own tractor. I just want to use the one I paid for."]
    ],
    questions: [
      { kind: 'gap', ask: 'The broken part cost ___ pounds.', answers: ['30', 'thirty'], at: 0 },
      { kind: 'pick', ask: 'Why did the tractor not start with the new sensor?', options: ['The software had to be unlocked first.', 'Jill had put it in the wrong way.', 'It was the wrong sensor.', 'The engine was broken as well.'], at: 2 },
      { kind: 'pick', ask: 'What did the delay mean for Jill?', options: ['Rain came before the harvest was in.', 'She had to buy another tractor.', 'She had to pay a fine.', 'She lost her job.'], at: 3 },
      { kind: 'pick', ask: 'What do the campaigners demand?', options: ['Owners must be allowed to repair their machines.', 'Machines must become cheaper.', 'Software must be free.', 'Technicians must come within a day.'], at: 4 },
      { kind: 'pick', ask: 'How do the manufacturers explain their rules?', options: ['Changes to the software can be dangerous.', 'Farmers do not want to do repairs.', 'Spare parts are hard to get.', 'Their technicians need the work.'], at: 5 },
      { kind: 'pick', ask: 'What other motive does the reporter suggest?', options: ['Repairs are a good business.', 'New machines are too expensive.', 'The software has faults.', 'Politicians support the companies.'], at: 6 },
      { kind: 'true', ask: 'It is already clear how strict new laws will be.', answer: 'false', at: 7 }
    ]
  },
  {
    id: 'hiring', level: 3, kind: 'interview', title: 'Rejected in four minutes', people: ['Host', 'Ben'],
    lines: [
      [0, 'Imagine you send off an application, and within four minutes you get a rejection. No human being can have read it. Ben, you used to work in human resources. Is that normal today?'],
      [1, "It's becoming normal. Large companies get hundreds of applications for one job, so a program sorts them first. It compares you with people who were successful there before."],
      [0, 'That sounds objective.'],
      [1, "It sounds objective, but that's the trap. If a company has mostly hired men in the past, the program learns that men are a good choice. It repeats the past and calls it a prediction."],
      [0, "Can't you simply remove the gender from the data?"],
      [1, "People have tried that. But then the program picks up other clues, for example the name of a women's football club under hobbies. The information is still there, just hidden."],
      [0, 'So should it be banned?'],
      [1, "I wouldn't go that far. People are unfair too, especially late on a Friday afternoon. But tell applicants that a program is used, check the results regularly, and let a person make the final decision."],
      [0, 'And what can our listeners do when they apply?'],
      [1, "Use the words from the job advertisement, if they're true. And keep the layout simple. A beautiful design with two columns is often read in the wrong order by the machine."]
    ],
    questions: [
      { kind: 'gap', ask: 'The rejection comes within ___ minutes.', answers: ['4', 'four'], at: 0 },
      { kind: 'pick', ask: 'Why do companies use such programs?', options: ['They get too many applications.', 'They want to hire more women.', 'The law tells them to.', 'They have no human resources department.'], at: 1 },
      { kind: 'pick', ask: 'What is the problem, according to Ben?', options: ['The program repeats unfair decisions from the past.', 'The program makes spelling mistakes.', 'The program is too slow.', 'The program cannot read long texts.'], at: 3 },
      { kind: 'pick', ask: 'Why is it not enough to remove the gender?', options: ['Other details still give it away.', 'Applicants write it down anyway.', 'The program then stops working.', 'Companies do not allow it.'], at: 5 },
      { kind: 'pick', ask: 'What does Ben demand?', options: ['A person must decide in the end.', 'Such programs must be banned.', 'Applications must be sent by post.', 'Every applicant must be invited.'], at: 7 },
      { kind: 'true', ask: 'Ben thinks that people always decide fairly.', answer: 'false', at: 7 },
      { kind: 'pick', ask: 'What is his advice on the layout?', options: ['Keep it simple.', 'Use two columns.', 'Add a photo.', 'Use bright colours.'], at: 9 }
    ]
  },
  {
    id: 'grid', level: 3, kind: 'talk', title: 'Power when the sun shines', people: ['Professor'],
    lines: [
      [0, 'Let me begin with something that sounds strange. The electricity grid cannot store electricity. At every moment, exactly as much power has to be produced as is used.'],
      [0, 'For a long time that was simple. When people switched on their kettles, a power station burned a little more coal. Production followed demand.'],
      [0, 'With wind and sun it is the other way round. They produce when the weather allows it, not when we are cooking. So in future demand will have to follow production.'],
      [0, 'How could that work? One answer is price. If electricity is cheap at noon on a sunny day, your car will charge then, and not at six in the evening when everybody comes home.'],
      [0, 'The important words here are your car, not you. Nobody wants to look at prices all day. The devices will have to do it themselves.'],
      [0, 'The second answer is storage. Batteries are good for a few hours. For several weeks without wind in winter they are far too expensive.'],
      [0, "The third answer is the least popular one: more power lines. The wind blows in the north, but much of the industry is in the south. Everybody is in favour of that, as long as the line isn't built next to their own house."],
      [0, 'None of these three will be enough alone. The question is not which one is right, but how we combine them.']
    ],
    questions: [
      { kind: 'pick', ask: 'What is special about the electricity grid?', options: ['Production and use must always be equal.', 'It can store power for a few hours.', 'It only works with coal.', 'It loses most of its power.'], at: 0 },
      { kind: 'pick', ask: 'What will change with wind and solar power?', options: ['Demand will have to follow production.', 'Production will have to follow demand.', 'People will have to cook with gas.', 'Power stations will burn more coal.'], at: 2 },
      { kind: 'gap', ask: 'On a sunny day electricity could be cheap at ___.', answers: ['noon', 'midday', '12', "12 o'clock"], at: 3 },
      { kind: 'pick', ask: 'Who should react to the price?', options: ['The devices themselves', 'Every customer', 'The power stations', 'The government'], at: 4 },
      { kind: 'pick', ask: 'What is the problem with batteries?', options: ['They are too expensive for long periods.', 'They are dangerous.', 'They only work in summer.', 'They cannot be recycled.'], at: 5 },
      { kind: 'pick', ask: 'Why are new power lines unpopular?', options: ['Nobody wants one near their home.', 'They cost too many jobs.', 'They do not reach the north.', 'They are bad for the industry.'], at: 6 },
      { kind: 'true', ask: 'The professor thinks that storage alone will solve the problem.', answer: 'false', at: 7 }
    ]
  }
];

export const listeningOf = (level: Level): Listening[] => LISTENING.filter((x) => x.level === level);

/** What was given: the text of the choice, "true" / "false" / "open", or what was typed. */
export function isRight(q: ListeningQuestion, given: string): boolean {
  if (q.kind === 'pick') return given === q.options[0];
  if (q.kind === 'true') return given === q.answer;
  // A slip of the pen in a word still shows that it was understood.
  return given.trim() !== '' && q.answers.some((a) => compareTyped(given, a) !== 'different');
}

/** From here on a text counts as understood. */
export const PASS = 60;
export const listeningPercent = (l: Listening, given: readonly string[]): number => Math.round((l.questions.filter((q, i) => isRight(q, given[i] ?? '')).length / l.questions.length) * 100);
/** How long it is read, in seconds: about 150 words a minute and a breath between two people. */
export const listeningSeconds = (l: Listening): number => Math.round(l.lines.reduce((n, [, text]) => n + text.split(/\s+/).length, 0) / 2.4 + l.lines.length * 0.4);
