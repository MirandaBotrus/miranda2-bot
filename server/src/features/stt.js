export default {
  id: 'stt',
  name: 'Распознавание голосовых',
  description:
    'Превращает голосовые сообщения в текст — дальше команды работают как обычно.',
  category: 'Сервис',
  defaultEnabled: true,
  passive: true,
  menu: [],

  settingsSchema: [
    {
      key: 'provider',
      type: 'select',
      options: [
        { value: 'auto', label: 'Авто (Groq → Gemini)' },
        { value: 'groq', label: 'Groq' },
        { value: 'gemini', label: 'Gemini' }
      ],
      label: 'Провайдер распознавания',
      default: 'auto'
    },
   
    {
      key: 'maxSeconds',
      type: 'number',
      label: 'Максимальная длина голосового (сек)',
      default: 60
    }
  ],

  async execute() {}
};