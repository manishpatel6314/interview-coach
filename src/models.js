// Small open models, in learning order. Each one teaches a job that AI engineers do. The code is Python and runs on a laptop.
const M = [
  { id: 'embed', model: 'sentence-transformers/all-MiniLM-L6-v2', skill: 'Search by meaning', size: '23 million parameters',
    what: 'Turns a sentence into a list of 384 numbers, called an embedding. Sentences with a similar meaning get similar numbers.',
    used: 'The first step of RAG: finding the right text to give to a language model before it answers.',
    code: `from sentence_transformers import SentenceTransformer

model = SentenceTransformer("sentence-transformers/all-MiniLM-L6-v2")
docs = ["Refunds take five working days.",
        "Open Settings to change your password.",
        "Our office is closed on Sunday."]
question = "When do I get my money back?"

doc_vectors = model.encode(docs)
scores = model.similarity(model.encode([question]), doc_vectors)[0]
for score, doc in sorted(zip(scores.tolist(), docs), reverse=True):
    print(round(score, 2), doc)`,
    out: `0.56 Refunds take five working days.
0.11 Our office is closed on Sunday.
0.1 Open Settings to change your password.`,
    steps: ['encode turns each text into numbers. You do this once for your documents and store the result.', 'The question is turned into numbers by the same model.', 'similarity compares the directions of the two lists. A higher number means a closer meaning.'],
    tries: ['Ask for an exact code such as “error E1042”. Does it still find the right line?', 'Ask something the documents do not answer. The top score is lower, but you still get a result.'],
    trap: 'Text longer than 256 word pieces is cut without a warning, so long documents must be split first. Changing the model means encoding every document again.',
    ask: ['How would you build search over ten thousand help articles using embeddings?', 'Your search by meaning misses exact product codes. Why, and how do you fix it?', 'How do you choose how to split long documents, and how do you know the split is good?'] },
  { id: 'rerank', model: 'cross-encoder/ms-marco-MiniLM-L6-v2', skill: 'Put the best result first', size: '23 million parameters',
    what: 'Reads a question and a passage together and scores how well the passage answers it.',
    used: 'The second step of RAG. A fast search finds about fifty passages, then this model picks the best few.',
    code: `from sentence_transformers import CrossEncoder

model = CrossEncoder("cross-encoder/ms-marco-MiniLM-L6-v2")
question = "How long does a refund take?"
found = ["Refunds are only for yearly plans.",
         "Money returns to your card in five working days.",
         "A refund needs your order number."]

for hit in model.rank(question, found):
    print(round(float(hit["score"]), 2), found[hit["corpus_id"]])`,
    out: `-2.46 Money returns to your card in five working days.
-3.2 Refunds are only for yearly plans.
-4.82 A refund needs your order number.`,
    steps: ['found is what a first, faster search would return.', 'The model reads each pair of question and passage together, so it notices detail that embeddings lose.', 'rank returns the passages from best to worst.'],
    tries: ['Add a passage with the same words but the wrong answer.', 'Time it with 10 passages and with 1,000. That shows why it is only the second step.'],
    trap: 'The scores order the results. They are not percentages, so pick any cut-off using your own test questions.',
    ask: ['Why use a reranker after vector search instead of only one of them?', 'Reranking makes answers better but adds delay on a phone. How do you decide whether to keep it?', 'How would you measure whether search quality improved after adding a reranker?'] },
  { id: 'generate', model: 'Qwen/Qwen3-0.6B', skill: 'Write text with a language model', size: '596 million parameters',
    what: 'A small chat model. It writes a reply one token at a time, and a token is a word or part of a word.',
    used: 'Seeing what happens inside a chat service: the message format, token counts and the settings that control the reply.',
    code: `from transformers import AutoModelForCausalLM, AutoTokenizer

name = "Qwen/Qwen3-0.6B"
tokenizer = AutoTokenizer.from_pretrained(name)
model = AutoModelForCausalLM.from_pretrained(name, dtype="auto")

messages = [{"role": "user", "content": "In one sentence, what does a cache do in a mobile app?"}]
text = tokenizer.apply_chat_template(messages, tokenize=False,
    add_generation_prompt=True, enable_thinking=False)
print(text)  # what the model really receives

inputs = tokenizer(text, return_tensors="pt")
output = model.generate(**inputs, max_new_tokens=80, do_sample=True, temperature=0.7)
reply = output[0][inputs.input_ids.shape[1]:]
print(len(reply), "tokens:", tokenizer.decode(reply, skip_special_tokens=True))`,
    out: `<|im_start|>user
In one sentence, what does a cache do in a mobile app?<|im_end|>
<|im_start|>assistant
<think>

</think>

23 tokens: A cache in a mobile app is a temporary storage location for data that's temporarily stored and then quickly accessed.`,
    steps: ['The chat template turns your messages into one long text with special markers.', 'The tokenizer turns that text into numbers.', 'generate adds one token at a time until it finishes or reaches max_new_tokens.', 'The output includes your prompt, so the code cuts it off before printing.'],
    tries: ['Ask only “Explain a cache in one sentence.” In our test it described a secret passage. Clear context matters.', 'Run it three times, then set do_sample=False, remove temperature and run it again.', 'Set enable_thinking=True and a higher max_new_tokens. Compare the quality and the time.'],
    trap: 'A small model can sound sure and be wrong. Check facts, and never treat fluent text as proof.',
    ask: ['What happens between a user pressing send and the first word appearing on screen?', 'When would you run a small open model instead of calling a hosted one?', 'What does temperature change, and what would you use for pulling data out of text?'] },
  { id: 'tools', model: 'Qwen/Qwen3-0.6B', skill: 'Let a model use a tool', size: 'The same model as before',
    what: 'The model does not run your function. It writes a request to call it, and your code decides what to do.',
    used: 'Every AI agent and MCP client works this way.',
    code: `import json, re
from transformers import AutoModelForCausalLM, AutoTokenizer

def get_order(order_id: str):
    """
    Look up the delivery status of one order.

    Args:
        order_id: The order number, for example A17.
    """
    return {"A17": "arrives on Friday"}.get(order_id, "not found")

name = "Qwen/Qwen3-0.6B"
tokenizer = AutoTokenizer.from_pretrained(name)
model = AutoModelForCausalLM.from_pretrained(name, dtype="auto")

messages = [{"role": "user", "content": "What is the delivery status of order A17?"}]
text = tokenizer.apply_chat_template(messages, tools=[get_order], tokenize=False,
    add_generation_prompt=True, enable_thinking=False)
inputs = tokenizer(text, return_tensors="pt")
output = model.generate(**inputs, max_new_tokens=100, do_sample=False)
reply = tokenizer.decode(output[0][inputs.input_ids.shape[1]:], skip_special_tokens=True)
print("Model wrote:", reply)

found = re.search(r"<tool_call>(.*?)</tool_call>", reply, re.S)
if found:
    call = json.loads(found.group(1))
    if call["name"] == "get_order":  # only run tools you allow
        print("Tool result:", get_order(**call["arguments"]))`,
    out: `Model wrote: <tool_call>
{"name": "get_order", "arguments": {"order_id": "A17"}}
</tool_call>
Tool result: arrives on Friday`,
    steps: ['The function’s name, types and description are added to the prompt.', 'The model replies with a tool name and arguments as JSON.', 'Your code checks the name and runs the function.', 'In a full agent, you add the result to the messages and ask the model again.'],
    tries: ['Ask “Where is my order A17?” instead. In our test the model did not call the tool, so test many ways of asking.', 'Ask about something else. Does it call the tool when it should not?'],
    trap: 'Treat the arguments as untrusted input. Check them, check what this user may see, and limit the number of steps.',
    ask: ['Walk me through one full turn of an agent that uses a tool.', 'The model calls a tool with wrong arguments. What should your system do?', 'How do you stop an agent from doing something harmful or running forever?'] },
  { id: 'ground', model: 'cross-encoder/nli-deberta-v3-small', skill: 'Catch made-up answers', size: '142 million parameters',
    what: 'Compares two sentences and says whether the first supports the second, contradicts it, or does not say.',
    used: 'Checking that an AI answer is backed by its source, in tests or before a user sees it.',
    code: `from sentence_transformers import CrossEncoder

model = CrossEncoder("cross-encoder/nli-deberta-v3-small")
labels = ["contradicts", "supports", "does not say"]
source = "Refunds take five working days and need an order number."
answers = ["You need an order number for a refund.",
           "Refunds arrive the same day.",
           "Most customers ask for a refund by email."]

scores = model.predict([(source, a) for a in answers])
for answer, row in zip(answers, scores):
    print(labels[row.argmax()], "|", answer)`,
    out: `supports | You need an order number for a refund.
contradicts | Refunds arrive the same day.
does not say | Most customers ask for a refund by email.`,
    steps: ['Each pair is the source first, then one claim from the answer.', 'The model gives three scores for each pair.', 'The highest score is the verdict.'],
    tries: ['Try “Refunds are free of charge.” The source does not say, but in our test the model said it contradicts.', 'Join a true claim and a false claim in one sentence. Then split them and compare.', 'Write ten claims, label them yourself and count how often the model agrees.'],
    trap: 'The checker makes mistakes too, so measure it on your own examples. It also checks against the source only. If the source is wrong or the search found the wrong page, a supported answer is still wrong.',
    ask: ['How would you find out how often your AI feature makes things up?', 'What would you do when a check says the answer is not supported by the source?', 'How do you build a test set for an AI feature that has just launched?'] },
  { id: 'private', model: 'dslim/bert-base-NER', skill: 'Hide names before sending text', size: '108 million parameters',
    what: 'Finds people, places and organisations in English text.',
    used: 'Removing private details before text goes to another company’s model or into your logs.',
    code: `from transformers import pipeline

find = pipeline("ner", model="dslim/bert-base-NER", aggregation_strategy="first")
text = "Asha Rao from Delhi asked Acme Bank about her loan."

hidden = text
for item in reversed(find(text)):  # from the end, so positions stay right
    print(item["entity_group"], item["word"], round(float(item["score"]), 2))
    hidden = hidden[:item["start"]] + "[" + item["entity_group"] + "]" + hidden[item["end"]:]
print(hidden)`,
    out: `ORG Acme Bank 1.0
LOC Delhi 1.0
PER Asha Rao 1.0
[PER] from [LOC] asked [ORG] about her loan.`,
    steps: ['The model gives each word piece a label, such as person or place.', 'aggregation_strategy joins the pieces into whole names. “first” gives a word the label of its first piece.', 'The code replaces each name, starting from the end of the text.'],
    tries: ['Change “first” to “simple”. In our test it cut Asha into two pieces.', 'Write the names in small letters. In our test it missed the person.', 'Add a phone number and an email address.'],
    trap: 'It does not look for phone numbers, emails or card numbers. Use fixed patterns for those, and expect some missed names.',
    ask: ['How do you protect private data when your app sends user text to an AI service?', 'Your filter misses some names. How do you measure that, and what else protects the user?', 'When is a small special model better than asking a large language model?'] },
  { id: 'speech', model: 'openai/whisper-base', skill: 'Turn speech into text', size: '73 million parameters',
    what: 'Listens to a recording and writes what was said. It supports many languages.',
    used: 'Captions, voice notes, meeting notes and voice assistants.',
    colab: 'The say command only works on a Mac. In Colab, upload your own short recording as hello.wav, one channel at 16,000 samples a second.',
    before: 'say -o hello.wav --data-format=LEI16@16000 "Please move my meeting with Asha to Friday at three."',
    code: `import soundfile
from transformers import pipeline

listen = pipeline("automatic-speech-recognition", model="openai/whisper-base")
sound, rate = soundfile.read("hello.wav")
result = listen({"raw": sound, "sampling_rate": rate})
print(result["text"])`,
    out: `Please move my meeting with Asha to Friday at 3.`,
    steps: ['The say command makes a short test recording on a Mac.', 'The recording is read as numbers, 16,000 for each second.', 'The model writes the text one token at a time, like a chat model.'],
    tries: ['Record yourself with background noise and compare the text.', 'Give it a few seconds of silence. It may write words nobody said.'],
    trap: 'An average error rate hides who it fails for. Test accents, noise, names and numbers separately.',
    ask: ['Would you run speech to text on the phone or on a server? Explain your choice.', 'How do you measure the quality of speech to text for your own users?', 'How would you design live captions that feel fast but can still correct themselves?'] },
  { id: 'tune', model: 'Qwen/Qwen3-0.6B', skill: 'Train a model on your examples', size: 'The same model as before',
    what: 'LoRA keeps the model as it is and trains a small set of extra weights beside it.',
    used: 'Teaching a fixed style, format or narrow task when better prompts are not enough.',
    code: `import torch
from peft import LoraConfig, get_peft_model
from transformers import AutoModelForCausalLM, AutoTokenizer

name = "Qwen/Qwen3-0.6B"
tokenizer = AutoTokenizer.from_pretrained(name)
model = AutoModelForCausalLM.from_pretrained(name, dtype=torch.float32)
model = get_peft_model(model, LoraConfig(r=8, lora_alpha=16,
    target_modules=["q_proj", "v_proj"], task_type="CAUSAL_LM"))
model.print_trainable_parameters()

examples = ["Message: app crashes on login. Team: mobile",
            "Message: charged twice this month. Team: billing",
            "Message: page is blank in Safari. Team: web"]
optimizer = torch.optim.AdamW((p for p in model.parameters() if p.requires_grad), lr=1e-3)
model.train()
for step in range(8):
    total = 0
    for text in examples:
        batch = tokenizer(text, return_tensors="pt")
        loss = model(**batch, labels=batch["input_ids"]).loss
        loss.backward()
        optimizer.step()
        optimizer.zero_grad()
        total += loss.item()
    print(step, round(total / len(examples), 2))

model.eval()
for new in ["app freezes when I open the camera", "I need a copy of my invoice"]:
    batch = tokenizer(f"Message: {new}. Team:", return_tensors="pt")
    output = model.generate(**batch, max_new_tokens=1, do_sample=False)
    print(new, "->", tokenizer.decode(output[0][-1]))

model.save_pretrained("team-lora")  # saves only the small extra weights`,
    out: `trainable params: 1,146,880 || all params: 597,196,800 || trainable%: 0.1920
0 6.22
1 3.06
2 1.55
3 0.81
4 0.3
5 0.21
6 0.17
7 0.16
app freezes when I open the camera ->  mobile
I need a copy of my invoice ->  billing`,
    steps: ['get_peft_model freezes the model and adds small trainable parts to two layers in each block.', 'The loss says how surprised the model is by your examples. Training lowers it.', 'Two new messages show what it learned. The code asks for one token, which is the team name.', 'Only the extra weights are saved: about 4 MB, next to 1.5 GB for the model.'],
    tries: ['Change r from 8 to 32 and compare the number of trainable parameters.', 'Write ten new messages, including some that fit no team. Count how many it gets right.'],
    trap: 'A falling loss on the training examples proves nothing by itself. Keep separate examples for testing, and compare with a good prompt first.',
    ask: ['When would you use better prompts, RAG or fine-tuning?', 'Explain LoRA to a mobile engineer who has never trained a model.', 'Your training loss is falling but users say answers got worse. What do you check?'] },
];
const PACKAGES = ['transformers', 'sentence-transformers', 'peft', 'torch', 'soundfile'];
const questions = (m) => m.ask.map((text, i) => ({ id: `hf-${m.id}-${i}`, track: 'ai', text, article: `Lesson: ${m.skill}. Model: ${m.model}\n${m.what}\n${m.used}\n${m.trap}\n\n${m.code}` }));
// Scores come from the normal practice history, so there is nothing extra to keep in step.
function list(history) {
  const all = M.map((m) => { const mine = history.filter((h) => h.id?.startsWith(`hf-${m.id}-`)); return { ...m, questions: questions(m), answered: new Set(mine.map((h) => h.id)).size, last: mine.at(-1)?.result.score ?? null }; });
  return { models: all, next: (all.find((m) => m.answered < m.ask.length) || all[0]).id, setup: `uv run --python 3.12 ${PACKAGES.map((x) => `--with ${x}`).join(' ')} python lesson.py` };
}
const find = (id) => { const m = M.find((x) => x.id === id); if (!m) throw new Error('This model is not in the list.'); return m; };
module.exports = { list, find };
