const colonialNames: Record<string, string> = {
  평양직할시: '平壌',
  무산: '茂山',
  창원시: '昌原',
  강계시: '江界',
  대동: '大同',
  강릉시: '江陵',
  광주광역시: '光州',
  창연: '長淵',
  김책시: '城津',
  음성: '陰城',
};

export const joseonDisplayName = (name: string) => colonialNames[name];
