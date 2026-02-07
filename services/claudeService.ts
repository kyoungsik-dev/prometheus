import Anthropic from "@anthropic-ai/sdk";
import { SyllabusAnalysis, Answer, LectureInfo } from "../types";

// Initialize Claude Client
// IMPORTANT: process.env.API_KEY is automatically injected.
const client = new Anthropic({
  apiKey: process.env.API_KEY,
  dangerouslyAllowBrowser: true,
});

/**
 * Extracts text from a syllabus image or PDF using Claude's multimodal capabilities.
 */
export const extractSyllabusFromFile = async (base64Data: string, mimeType: string): Promise<string> => {
  try {
    const contentBlock: Anthropic.ImageBlockParam | Anthropic.DocumentBlockParam =
      mimeType === "application/pdf"
        ? {
            type: "document",
            source: {
              type: "base64",
              media_type: "application/pdf",
              data: base64Data,
            },
          }
        : {
            type: "image",
            source: {
              type: "base64",
              media_type: mimeType as "image/jpeg" | "image/png" | "image/gif" | "image/webp",
              data: base64Data,
            },
          };

    const response = await client.messages.create({
      model: "claude-sonnet-4-20250514",
      max_tokens: 4096,
      messages: [
        {
          role: "user",
          content: [
            contentBlock,
            {
              type: "text",
              text: "이 파일(이미지 또는 PDF)에 있는 강의계획서 내용을 텍스트로 추출해줘. 마크다운 형식으로 구조화해서 정리해줘. 다른 설명은 제외하고 내용만 출력해.",
            },
          ],
        },
      ],
    });

    const textBlock = response.content.find((block) => block.type === "text");
    return textBlock && textBlock.type === "text" ? textBlock.text : "";
  } catch (error) {
    console.error("Error extracting text from file:", error);
    throw new Error("파일에서 텍스트를 추출하는데 실패했습니다. 파일 형식을 확인해주세요.");
  }
};

/**
 * Analyzes the uploaded syllabus to identify missing information.
 */
export const analyzeSyllabus = async (syllabusText: string, info?: LectureInfo | null): Promise<SyllabusAnalysis> => {
  try {
    const infoBlock = info ? `
      **Lecture Metadata (provided by user):**
      - 기업명: ${info.companyName || '미입력'}
      - 수업명: ${info.className || '미입력'}
      - 대상: ${info.targetAudience || '미입력'}
      - 주요 키워드: ${info.keywords || '미입력'}
      - 수업시수: ${info.classHours}시간
    ` : '';

    const prompt = `
      You are an expert instructional designer. Analyze the following syllabus text and lecture metadata.
      Determine if there is enough information to create a high-quality lecture slide deck appropriate for the given class hours.
      
      ${infoBlock}

      Look for missing critical details such as:
      1. Target Audience Level (Beginner, Advanced, etc.) — consider what's already provided in metadata
      2. Specific Learning Objectives (if vague)
      3. Tone of the lecture (Academic, Casual, Professional)
      4. Key constraints (Time limits, specific tools to use)
      5. Focus areas (Theory vs. Practice)

      Do NOT ask about information that is already provided in the metadata above.
      If information is missing, generate 3-5 specific questions in Korean (한국어) to ask the user to clarify these details.
      Also provide the summary in Korean.

      Syllabus:
      """
      ${syllabusText}
      """
    `;

    const response = await client.messages.create({
      model: "claude-sonnet-4-20250514",
      max_tokens: 4096,
      tools: [
        {
          name: "analyze_syllabus",
          description: "Return the structured analysis of the syllabus including whether info is missing, a summary, and clarifying questions.",
          input_schema: {
            type: "object" as const,
            properties: {
              missingInfo: {
                type: "boolean",
                description: "True if important details are missing, False if the syllabus is very comprehensive.",
              },
              summary: {
                type: "string",
                description: "A brief 1-sentence summary of the syllabus topic in Korean.",
              },
              questions: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    id: { type: "string" },
                    question: { type: "string", description: "The question in Korean." },
                    context: {
                      type: "string",
                      description: "Brief explanation of why this info helps generate better slides, in Korean.",
                    },
                    type: { type: "string", enum: ["text", "choice"] },
                    options: {
                      type: "array",
                      items: { type: "string" },
                      description: "Options in Korean if type is choice, otherwise empty array.",
                    },
                  },
                  required: ["id", "question", "context", "type"],
                },
              },
            },
            required: ["missingInfo", "summary", "questions"],
          },
        },
      ],
      tool_choice: { type: "tool", name: "analyze_syllabus" },
      messages: [{ role: "user", content: prompt }],
    });

    const toolBlock = response.content.find((block) => block.type === "tool_use");
    if (toolBlock && toolBlock.type === "tool_use") {
      return toolBlock.input as SyllabusAnalysis;
    }
    throw new Error("No structured response received from Claude.");
  } catch (error) {
    console.error("Error analyzing syllabus:", error);
    throw new Error("Failed to analyze syllabus. Please try again.");
  }
};

/**
 * Generates the final lecture materials based on syllabus and user answers.
 */
export const generateLectureMaterial = async (syllabusText: string, answers: Answer[], info?: LectureInfo | null): Promise<string> => {
  try {
    const answersText = answers.map((a) => `Q: ${a.questionText}\nA: ${a.answer}`).join("\n\n");

    const infoBlock = info ? `
      **Lecture Metadata:**
      - 기업명: ${info.companyName || '미입력'}
      - 수업명: ${info.className || '미입력'}
      - 대상: ${info.targetAudience || '미입력'}
      - 주요 키워드: ${info.keywords || '미입력'}
      - 수업시수: ${info.classHours}시간
    ` : '';

    const targetSlides = info.slideCount || Math.round(info.classHours * 17);
    const slidesGuidance = info ? `
      **VOLUME GUIDELINE (CRITICAL):**
      - This lecture is **${info.classHours} hour(s)** long.
      - The user requested approximately **${targetSlides} slides**. Generate close to this number (±5 is acceptable).
      - Each slide should contain enough content to fill about ${Math.round((info.classHours * 60) / targetSlides)} minutes of lecture time.
      - Include breaks/활동 slides every 30-45 minutes for lectures longer than 1 hour.
      ${info.companyName ? `- The title slide should include the company name: "${info.companyName}".` : ''}
      ${info.className ? `- The lecture title should be: "${info.className}".` : ''}
      ${info.keywords ? `- Make sure to thoroughly cover these key topics/keywords: ${info.keywords}.` : ''}
      ${info.targetAudience ? `- Tailor the depth and examples to the target audience: ${info.targetAudience}.` : ''}
    ` : '';

    const prompt = `
      You are a world-class educational content creator.
      Your task has TWO phases: (1) Draft the lecture slides, then (2) Self-review and revise.

      **IMPORTANT**: All generated content must be in **Korean** (한국어).

      **STRICT RULE**: 
      - DO NOT include any introductory remarks, conversational filler, or summary of the request.
      - DO NOT output review notes, checklists, or meta-commentary.
      - ONLY output the FINAL revised Markdown lecture content.
      - START IMMEDIATELY with the first slide header (# Title).

      ${infoBlock}

      **Source Material:**
      Syllabus:
      """
      ${syllabusText}
      """

      **User Clarifications:**
      """
      ${answersText}
      """

      ${slidesGuidance}

      **Output Requirements:**
      1.  **Format**: Markdown. Use # for Slide Titles, ## for Main Points, - for bullets.
      2.  **Structure**:
          *   **Title Slide**: Topic, Presenter Name placeholder${info?.companyName ? `, Company: ${info.companyName}` : ''}.
          *   **Agenda**: What will be covered.
          *   **Learning Objectives**: Clear goals.
          *   **Content Slides**: Break down the syllabus topics into logical slides. Each slide should have substantial content.
          *   **Activity/Discussion**: Include at least one interactive element or discussion question based on the content.
          *   **Conclusion/Summary**: Key takeaways.
          *   **Speaker Notes**: For every slide, add a 'Speaker Notes:' section in blockquotes (>) at the bottom of the slide section.
      3.  **Tone**: Adapt to the user's clarified audience and tone.
      4.  **Visuals**: Suggest an image description for key slides in italic *(Image suggestion: ...)*.

      ---

      **PHASE 2 — SELF-REVIEW (perform internally before outputting):**
      After drafting all slides, review every slide against ALL of the following criteria and revise as needed.
      Do NOT output the review itself — only output the final, revised slides.

      Review checklist:
      1. **정확성** — 기술 용어, 코드 예제, 수치, 개념 설명이 정확한가? 잘못된 정보가 있으면 수정하라.
      2. **대상 적합성** — 대상(${info?.targetAudience || '수업 대상'})이 이해할 수 있는 수준인가? 너무 쉽거나 어렵지 않은가? 수준에 맞게 조정하라.
      3. **흐름과 구성** — 슬라이드 순서가 자연스러운가? 앞 내용이 뒤 내용의 선행 지식이 되는가? 순서가 부적절하면 재배치하라.
      4. **설명 방법** — 더 직관적인 비유, 예제, 시각적 설명이 가능한가? 추상적 설명은 구체적 비유나 예시로 보강하라.
      5. **실무 연결** — 해당 기업(${info?.companyName || '기업'}, 업종)의 실무와 연결된 예시가 충분한가? 부족하면 실무 사례를 추가하라.
      6. **분량 균형** — 슬라이드마다 내용 양이 적절한가? 너무 빈약한 슬라이드는 보강하고, 너무 빽빽한 슬라이드는 분할하라.
      7. **중복·누락** — 겹치는 내용은 없는가? 빠진 핵심 내용은 없는가? 중복은 제거하고 누락은 보충하라.
    `;

    const response = await client.messages.create({
      model: "claude-sonnet-4-20250514",
      max_tokens: 8192,
      thinking: {
        type: "enabled",
        budget_tokens: 2048,
      },
      messages: [{ role: "user", content: prompt }],
    });

    const textBlock = response.content.find((block) => block.type === "text");
    return textBlock && textBlock.type === "text" ? textBlock.text : "# Error generating content.";
  } catch (error) {
    console.error("Error generating material:", error);
    throw new Error("Failed to generate lecture materials.");
  }
};

/**
 * Generates HTML slides from markdown lecture content using Claude Opus.
 */
export const generateHTMLSlides = async (markdownContent: string): Promise<string[]> => {
  try {
    const prompt = `You are a world-class presentation designer. Convert the following Markdown lecture content into beautiful, professional HTML slides.

**CRITICAL RULES:**
1. Split the content into individual slides. Use exactly "<!-- SLIDE_BREAK -->" as the separator between slides (do NOT put it before the first slide or after the last slide).
2. Each slide is a self-contained HTML fragment designed for a DARK background (#1c1917).
3. Use Tailwind CSS classes for all styling (Tailwind CDN is loaded globally).
4. All text must be light-colored for readability on dark backgrounds.
5. For code blocks, use <pre class="language-XXX"><code class="language-XXX">...code...</code></pre> where XXX is the language (e.g., javascript, python, html, css, typescript, java, sql, bash). Prism.js is loaded and will handle syntax highlighting.
6. Code inside <code> tags MUST be HTML-escaped (use &lt; for <, &gt; for >, &amp; for &, etc.)
7. DO NOT include <html>, <head>, <body>, or <script> tags.
8. DO NOT add any explanation. Output ONLY the HTML slides.
9. START immediately with the first slide's HTML.

**DESIGN GUIDELINES:**
- Each slide MUST be designed for a 16:9 aspect ratio viewport. Wrap each slide in a container with: min-h-[100vh] w-full, and use flex/grid layouts to center and distribute content within this space.
- Title slides: Use very large text (text-5xl or text-6xl), bold, centered layout with accent color highlights.
- Content slides: Use clear hierarchy — large headings (text-3xl), sub-headings (text-xl), and well-spaced bullet points.
- Bullet points: Use flex layouts with orange-400 accent markers (small squares or circles).
- Code slides: Code blocks should stand out with rounded corners, subtle borders, and a slightly lighter dark background (bg-stone-800/50).
- Use orange-400/orange-500 as the primary accent color for highlights, decorative elements, and emphasis.
- Use white (text-white) for primary text, stone-400 for secondary text.
- Add visual structure with borders (border-white/10), dividers, and spacing.
- Keep each slide clean and focused — avoid cramming too much content.
- Speaker notes (lines starting with >) should be EXCLUDED from the slides.
- Image suggestions (italic text) should be shown as placeholder boxes with the description.

**Markdown Content:**
"""
${markdownContent}
"""`;

    const response = await client.messages.create({
      model: "claude-opus-4-20250514",
      max_tokens: 16384,
      thinking: {
        type: "enabled",
        budget_tokens: 4096,
      },
      messages: [{ role: "user", content: prompt }],
    });

    const textBlock = response.content.find((block) => block.type === "text");
    const html = textBlock && textBlock.type === "text" ? textBlock.text : "";

    if (!html) {
      throw new Error("Empty response from Claude.");
    }

    const slides = html
      .split("<!-- SLIDE_BREAK -->")
      .map((s) => s.trim())
      .filter((s) => s.length > 0);

    if (slides.length === 0) {
      throw new Error("No slides generated.");
    }

    return slides;
  } catch (error) {
    console.error("Error generating HTML slides:", error);
    throw new Error("슬라이드 생성에 실패했습니다. 다시 시도해주세요.");
  }
};

/**
 * Refines a specific slide based on user instruction.
 */
export const refineSlideContent = async (currentSlideContent: string, instruction: string): Promise<string> => {
  try {
    const prompt = `
      You are an expert presentation editor. 
      Update the following Markdown slide content based on the user's instruction.
      
      **Original Slide:**
      """
      ${currentSlideContent}
      """

      **User Instruction:**
      "${instruction}"

      **STRICT REQUIREMENTS:**
      1. Keep the output in **Korean** (unless the user asks to translate).
      2. Maintain Markdown format (# for title, bullets, etc.).
      3. **ONLY output the updated content for this specific slide.** 
      4. **DO NOT add any conversational filler, explanations, or introductory text.**
      5. START IMMEDIATELY with the slide content (e.g., # Slide Title).
    `;

    const response = await client.messages.create({
      model: "claude-sonnet-4-20250514",
      max_tokens: 4096,
      messages: [{ role: "user", content: prompt }],
    });

    const textBlock = response.content.find((block) => block.type === "text");
    return textBlock && textBlock.type === "text" ? textBlock.text : currentSlideContent;
  } catch (error) {
    console.error("Error refining slide:", error);
    throw new Error("슬라이드 수정 중 오류가 발생했습니다.");
  }
};
